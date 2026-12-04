import hashlib
import os
import uuid

from fastapi import UploadFile

from .config import settings

CHUNK_SIZE = 1024 * 1024


def ensure_upload_dir() -> None:
    os.makedirs(settings.upload_dir, exist_ok=True)


def save_upload_file(upload_file: UploadFile) -> tuple[str, int, str]:
    """Stream the upload to disk, returning (stored_filename, size, sha256)."""
    ensure_upload_dir()
    ext = os.path.splitext(upload_file.filename or "")[1]
    stored_filename = f"{uuid.uuid4().hex}{ext}"
    dest_path = os.path.join(settings.upload_dir, stored_filename)

    sha256 = hashlib.sha256()
    size = 0
    with open(dest_path, "wb") as dest:
        while chunk := upload_file.file.read(CHUNK_SIZE):
            dest.write(chunk)
            sha256.update(chunk)
            size += len(chunk)

    return stored_filename, size, sha256.hexdigest()


def save_bytes(original_filename: str, raw: bytes) -> tuple[str, int, str]:
    """Like save_upload_file, but for bytes already in memory (used by importers)."""
    ensure_upload_dir()
    ext = os.path.splitext(original_filename or "")[1]
    stored_filename = f"{uuid.uuid4().hex}{ext}"
    dest_path = os.path.join(settings.upload_dir, stored_filename)
    with open(dest_path, "wb") as dest:
        dest.write(raw)
    return stored_filename, len(raw), hashlib.sha256(raw).hexdigest()


def file_path(stored_filename: str) -> str:
    return os.path.join(settings.upload_dir, stored_filename)


def delete_file(stored_filename: str) -> None:
    path = file_path(stored_filename)
    if os.path.exists(path):
        os.remove(path)
