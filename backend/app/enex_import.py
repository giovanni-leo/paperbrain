import base64
import mimetypes
import os
import re

from lxml import etree

from . import models
from .database import SessionLocal
from .import_jobs import add_error, increment, update_job
from .storage import file_path, save_bytes
from .text_index import notify
from .thumbnails import generate_thumbnail

_TITLE_RE = re.compile(r"<title>(.*?)</title>", re.DOTALL)


def iter_raw_notes(path: str):
    """Yield each <note>...</note> chunk as raw text, found by scanning for
    the literal record markers rather than requiring the whole file to be
    well-formed XML. Real Evernote exports of large notebooks are
    occasionally not quite well-formed (a stray "]]>" inside one note's
    content, say) — parsing the file as a single XML document means one bad
    note takes the rest of a multi-thousand-note export down with it.
    Splitting on the markers first means a broken note can only break
    itself."""
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        buffer: list[str] = []
        in_note = False
        for line in f:
            stripped = line.strip()
            if not in_note:
                if stripped == "<note>":
                    in_note = True
                    buffer = [line]
                continue
            buffer.append(line)
            if stripped == "</note>":
                yield "".join(buffer)
                in_note = False
                buffer = []


def count_notes(path: str) -> int:
    return sum(1 for _ in iter_raw_notes(path))


def _parse_note(raw: str):
    try:
        parser = etree.XMLParser(recover=True, huge_tree=True)
        return etree.fromstring(raw.encode("utf-8"), parser=parser)
    except etree.XMLSyntaxError:
        return None


def _fallback_title(raw: str) -> str:
    match = _TITLE_RE.search(raw)
    return match.group(1).strip() if match else "Nota non leggibile"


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
    """Runs in a background thread. Paperbrain only keeps documents, so a
    note's attachments become Documents tagged with that note's own Evernote
    tags (plus tag_name, if given, applied on top of everything); a note's
    text body is discarded, and a note with no attachments contributes
    nothing. Each note is parsed independently, so one malformed note is
    recorded as an error and skipped instead of aborting the whole import."""
    db = SessionLocal()
    try:
        tag_cache: dict[str, models.Tag] = {}
        extra_tag = _get_or_create_tag_cached(db, tag_cache, tag_name) if tag_name else None

        total = count_notes(enex_path)
        update_job(job_id, total=total, status="running")

        pending_commits = 0
        for raw in iter_raw_notes(enex_path):
            title = "?"
            try:
                elem = _parse_note(raw)
                if elem is None:
                    title = _fallback_title(raw)
                    raise ValueError("nota XML non interpretabile (file .enex malformato in questo punto)")

                title = (elem.findtext("title") or "Documento senza titolo").strip()
                resources = elem.findall("resource")
                note_tags = _note_tags(elem, db, tag_cache, extra_tag)

                for i, res in enumerate(resources, 1):
                    data_el = res.find("data")
                    if data_el is None or not data_el.text:
                        continue
                    raw_bytes = base64.b64decode(data_el.text)
                    mime = res.findtext("mime") or "application/octet-stream"

                    attrs = res.find("resource-attributes")
                    filename = attrs.findtext("file-name") if attrs is not None else None
                    if not filename:
                        ext = mimetypes.guess_extension(mime) or ""
                        filename = f"{title[:40] or 'allegato'}-{i}{ext}"

                    stored_filename, size, checksum = save_bytes(filename, raw_bytes)
                    thumbnail_filename = generate_thumbnail(stored_filename, mime, file_path(stored_filename))
                    doc_title = title if len(resources) == 1 else f"{title} ({i})"
                    document = models.Document(
                        title=doc_title,
                        original_filename=filename,
                        stored_filename=stored_filename,
                        mime_type=mime,
                        file_size=size,
                        checksum=checksum,
                        thumbnail_filename=thumbnail_filename,
                        tags=note_tags,
                    )
                    db.add(document)
                    increment(job_id, documents_created=1)

                pending_commits += 1
                if pending_commits >= 25:
                    db.commit()
                    notify()
                    pending_commits = 0

            except Exception as exc:  # keep going; record and move on
                db.rollback()
                add_error(job_id, f"{title}: {exc}")
                increment(job_id, skipped=1)

            increment(job_id, processed=1)

        db.commit()
        notify()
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
