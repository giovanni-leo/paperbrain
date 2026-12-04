#!/usr/bin/env python3
"""Import notes and attachments from an Evernote .enex export into Paperbrain.

Usage:
    pip install requests
    python3 import_evernote.py privato.enex \
        --url https://leo.internet-box.ch:5000 \
        --username admin --password '...' \
        --tag privato

For each note in the .enex file:
  - every attachment becomes a Document
  - the note's text becomes a Note, linked to all of its attachments (if any)
  - tags already present on the note in Evernote are kept (different notes
    can have different tags); --tag, if given, is an extra tag applied to
    everything on top of those

Add --dry-run to see what would happen without uploading anything, and
--insecure (default: on) controls whether to verify Paperbrain's TLS
certificate — leave the default if Paperbrain is still using the
self-signed certificate described in the project README.
"""
import argparse
import base64
import mimetypes
import re
import sys
import xml.etree.ElementTree as ET

try:
    import requests
    import urllib3
except ImportError:
    sys.exit("This script needs the 'requests' package: pip install requests")

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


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
    result = []
    for line in lines:
        if line or (result and result[-1]):
            result.append(line)
    return "\n".join(result).strip()


def get_or_create_tag(base_url, auth, verify, name, cache):
    if name in cache:
        return cache[name]
    r = requests.get(f"{base_url}/api/tags", auth=auth, verify=verify)
    r.raise_for_status()
    for tag in r.json():
        if tag["name"] == name:
            cache[name] = tag["id"]
            return tag["id"]
    r = requests.post(f"{base_url}/api/tags", auth=auth, verify=verify, json={"name": name})
    r.raise_for_status()
    tag_id = r.json()["id"]
    cache[name] = tag_id
    return tag_id


def note_tag_ids(note, base_url, auth, verify, cache, extra_tag_id):
    names = [t.text.strip() for t in note.findall("tag") if t.text and t.text.strip()]
    tag_ids = {get_or_create_tag(base_url, auth, verify, name, cache) for name in names}
    if extra_tag_id:
        tag_ids.add(extra_tag_id)
    return list(tag_ids)


def upload_document(base_url, auth, verify, filename, content_bytes, mime_type, title, tag_ids):
    files = {"file": (filename, content_bytes, mime_type)}
    data = {"title": title, "tag_ids": ",".join(tag_ids)}
    r = requests.post(f"{base_url}/api/documents", auth=auth, verify=verify, files=files, data=data)
    r.raise_for_status()
    return r.json()


def create_note(base_url, auth, verify, title, body, tag_ids, document_ids=None):
    payload = {"title": title, "body": body, "tag_ids": tag_ids}
    if document_ids:
        payload["document_ids"] = document_ids
    r = requests.post(f"{base_url}/api/notes", auth=auth, verify=verify, json=payload)
    r.raise_for_status()
    return r.json()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("enex_file", help="Path to the exported .enex file")
    parser.add_argument("--url", required=True, help="Paperbrain base URL, e.g. https://leo.internet-box.ch:5000")
    parser.add_argument("--username", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument(
        "--tag",
        default=None,
        help='Extra tag applied to everything imported, on top of each note\'s own Evernote tags, e.g. "privato"',
    )
    parser.add_argument(
        "--verify-tls",
        action="store_true",
        help="Verify Paperbrain's TLS certificate (off by default, since it's self-signed for now)",
    )
    parser.add_argument("--dry-run", action="store_true", help="Parse and print what would be uploaded, without calling the API")
    args = parser.parse_args()

    auth = requests.auth.HTTPBasicAuth(args.username, args.password)
    verify = args.verify_tls

    tree = ET.parse(args.enex_file)
    notes = tree.getroot().findall("note")
    print(f"Trovate {len(notes)} note in {args.enex_file}")

    tag_cache = {}
    if args.dry_run:
        extra_tag_id = None
    elif args.tag:
        extra_tag_id = get_or_create_tag(args.url, auth, verify, args.tag, tag_cache)
        print(f"Tag '{args.tag}' pronto (id={extra_tag_id})")
    else:
        extra_tag_id = None

    for i, note in enumerate(notes, 1):
        title = (note.findtext("title") or f"Nota senza titolo {i}").strip()
        body = strip_enml(note.findtext("content") or "")
        resources = note.findall("resource")

        print(f"[{i}/{len(notes)}] {title!r} — {len(resources)} allegati")

        if args.dry_run:
            continue

        tag_ids = note_tag_ids(note, args.url, auth, verify, tag_cache, extra_tag_id)

        uploaded_doc_ids = []
        for j, res in enumerate(resources, 1):
            data_el = res.find("data")
            if data_el is None or not data_el.text:
                continue
            raw = base64.b64decode(data_el.text)
            mime = res.findtext("mime") or "application/octet-stream"

            attrs = res.find("resource-attributes")
            filename = attrs.findtext("file-name") if attrs is not None else None
            if not filename:
                ext = mimetypes.guess_extension(mime) or ""
                filename = f"{title[:40] or 'allegato'}-{j}{ext}"

            doc_title = title if len(resources) == 1 else f"{title} ({j})"
            doc = upload_document(args.url, auth, verify, filename, raw, mime, doc_title, tag_ids)
            print(f"    -> documento caricato: {doc['id']} ({filename})")
            uploaded_doc_ids.append(doc["id"])

        create_note(args.url, auth, verify, title, body, tag_ids, document_ids=uploaded_doc_ids)
        print("    -> nota creata")

    print("Fatto." if not args.dry_run else "Dry-run completato, nessuna modifica effettuata.")


if __name__ == "__main__":
    main()
