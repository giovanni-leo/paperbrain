#!/usr/bin/env python3
"""Import notes and attachments from an Evernote .enex export into Paperbrain.

Usage:
    pip install requests
    python3 import_evernote.py privato.enex \
        --url https://leo.internet-box.ch:5000 \
        --username admin --password '...' \
        --tag privato

For each note in the .enex file:
  - every attachment becomes a Document, tagged with --tag
  - the note's text becomes a Note, tagged with --tag (and linked to its
    single attachment, if there's exactly one)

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


def get_or_create_tag(base_url, auth, verify, name):
    r = requests.get(f"{base_url}/api/tags", auth=auth, verify=verify)
    r.raise_for_status()
    for tag in r.json():
        if tag["name"] == name:
            return tag["id"]
    r = requests.post(f"{base_url}/api/tags", auth=auth, verify=verify, json={"name": name})
    r.raise_for_status()
    return r.json()["id"]


def upload_document(base_url, auth, verify, filename, content_bytes, mime_type, title, tag_id):
    files = {"file": (filename, content_bytes, mime_type)}
    data = {"title": title, "tag_ids": tag_id}
    r = requests.post(f"{base_url}/api/documents", auth=auth, verify=verify, files=files, data=data)
    r.raise_for_status()
    return r.json()


def create_note(base_url, auth, verify, title, body, tag_id, document_id=None):
    payload = {"title": title, "body": body, "tag_ids": [tag_id]}
    if document_id:
        payload["document_id"] = document_id
    r = requests.post(f"{base_url}/api/notes", auth=auth, verify=verify, json=payload)
    r.raise_for_status()
    return r.json()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("enex_file", help="Path to the exported .enex file")
    parser.add_argument("--url", required=True, help="Paperbrain base URL, e.g. https://leo.internet-box.ch:5000")
    parser.add_argument("--username", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--tag", required=True, help='Tag to apply to everything imported, e.g. "privato"')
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

    if args.dry_run:
        tag_id = None
    else:
        tag_id = get_or_create_tag(args.url, auth, verify, args.tag)
        print(f"Tag '{args.tag}' pronto (id={tag_id})")

    for i, note in enumerate(notes, 1):
        title = (note.findtext("title") or f"Nota senza titolo {i}").strip()
        body = strip_enml(note.findtext("content") or "")
        resources = note.findall("resource")

        print(f"[{i}/{len(notes)}] {title!r} — {len(resources)} allegati")

        if args.dry_run:
            continue

        uploaded_doc_id = None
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
            doc = upload_document(args.url, auth, verify, filename, raw, mime, doc_title, tag_id)
            print(f"    -> documento caricato: {doc['id']} ({filename})")
            if len(resources) == 1:
                uploaded_doc_id = doc["id"]

        if body or not resources:
            create_note(args.url, auth, verify, title, body, tag_id, document_id=uploaded_doc_id)
            print("    -> nota creata")

    print("Fatto." if not args.dry_run else "Dry-run completato, nessuna modifica effettuata.")


if __name__ == "__main__":
    main()
