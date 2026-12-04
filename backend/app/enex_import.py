import base64
import mimetypes
import os
import re
from xml.etree import ElementTree as ET

from . import models
from .database import SessionLocal
from .import_jobs import add_error, increment, update_job
from .storage import save_bytes


def strip_enml(content: str) -> str:
    """Turn Evernote's ENML/HTML note content into reasonably readable plain text."""
    text = content or ""
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</div>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</p>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    for entity, replacement in (
        ("&nbsp;", " "),
        ("&amp;", "&"),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", '"'),
    ):
        text = text.replace(entity, replacement)

    lines = [line.strip() for line in text.splitlines()]
    result: list[str] = []
    for line in lines:
        if line or (result and result[-1]):
            result.append(line)
    return "\n".join(result).strip()


def count_notes(path: str) -> int:
    count = 0
    for _, elem in ET.iterparse(path, events=("end",)):
        if elem.tag == "note":
            count += 1
            elem.clear()
    return count


def iter_notes(path: str):
    for _, elem in ET.iterparse(path, events=("end",)):
        if elem.tag == "note":
            yield elem
            elem.clear()


def _get_or_create_tag(db, name: str) -> models.Tag:
    tag = db.query(models.Tag).filter(models.Tag.name == name).first()
    if tag:
        return tag
    tag = models.Tag(name=name)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag


def _get_or_create_tag_cached(db, cache: dict[str, models.Tag], name: str) -> models.Tag:
    tag = cache.get(name)
    if tag is None:
        tag = _get_or_create_tag(db, name)
        cache[name] = tag
    return tag


def _note_tags(elem, db, cache: dict[str, models.Tag], extra_tag: models.Tag | None) -> list[models.Tag]:
    """Evernote notes carry their own <tag> elements; use those (each note can
    have different tags), plus the optional single tag applied to the whole
    import, if given."""
    names = [t.text.strip() for t in elem.findall("tag") if t.text and t.text.strip()]
    result = {name: _get_or_create_tag_cached(db, cache, name) for name in names}
    if extra_tag is not None:
        result[extra_tag.name] = extra_tag
    return list(result.values())


def run_enex_import(job_id: str, enex_path: str, tag_name: str | None) -> None:
    """Runs in a background thread. Every Evernote note becomes a Paperbrain
    Note (title + text), and every attachment becomes a Document; when a note
    has attachments, the Note stays and is linked to all of them, so nothing
    is lost. Each note's own Evernote tags are preserved; tag_name, if given,
    is an extra tag applied on top of those for the whole import."""
    db = SessionLocal()
    try:
        tag_cache: dict[str, models.Tag] = {}
        extra_tag = _get_or_create_tag_cached(db, tag_cache, tag_name) if tag_name else None

        total = count_notes(enex_path)
        update_job(job_id, total=total, status="running")

        pending_commits = 0
        for elem in iter_notes(enex_path):
            title = "?"
            try:
                title = (elem.findtext("title") or "Nota senza titolo").strip()
                resources = elem.findall("resource")
                note_tags = _note_tags(elem, db, tag_cache, extra_tag)

                documents = []
                for i, res in enumerate(resources, 1):
                    data_el = res.find("data")
                    if data_el is None or not data_el.text:
                        continue
                    raw = base64.b64decode(data_el.text)
                    mime = res.findtext("mime") or "application/octet-stream"

                    attrs = res.find("resource-attributes")
                    filename = attrs.findtext("file-name") if attrs is not None else None
                    if not filename:
                        ext = mimetypes.guess_extension(mime) or ""
                        filename = f"{title[:40] or 'allegato'}-{i}{ext}"

                    stored_filename, size, checksum = save_bytes(filename, raw)
                    doc_title = title if len(resources) == 1 else f"{title} ({i})"
                    document = models.Document(
                        title=doc_title,
                        original_filename=filename,
                        stored_filename=stored_filename,
                        mime_type=mime,
                        file_size=size,
                        checksum=checksum,
                        tags=note_tags,
                    )
                    db.add(document)
                    documents.append(document)
                    increment(job_id, documents_created=1)

                body = strip_enml(elem.findtext("content") or "")
                note = models.Note(title=title, body=body, tags=note_tags, documents=documents)
                db.add(note)
                increment(job_id, notes_created=1)

                pending_commits += 1
                if pending_commits >= 25:
                    db.commit()
                    pending_commits = 0

            except Exception as exc:  # keep going; record and move on
                db.rollback()
                add_error(job_id, f"{title}: {exc}")
                increment(job_id, skipped=1)

            increment(job_id, processed=1)

        db.commit()
        update_job(job_id, status="completed")
    except Exception as exc:
        update_job(job_id, status="failed")
        add_error(job_id, f"Importazione interrotta: {exc}")
    finally:
        db.close()
        try:
            os.remove(enex_path)
        except OSError:
            pass
