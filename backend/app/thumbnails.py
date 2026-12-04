import os

from PIL import Image

from .config import settings

THUMBNAIL_DIR_NAME = "thumbnails"
THUMBNAIL_MAX_SIZE = 320


def _thumbnail_dir() -> str:
    path = os.path.join(settings.upload_dir, THUMBNAIL_DIR_NAME)
    os.makedirs(path, exist_ok=True)
    return path


def thumbnail_path(thumbnail_filename: str) -> str:
    return os.path.join(_thumbnail_dir(), thumbnail_filename)


def generate_thumbnail(stored_filename: str, mime_type: str, source_path: str) -> str | None:
    """Best-effort small JPEG preview of a document's first page (PDF) or
    the image itself, so the document list can show a thumbnail instead of
    a generic icon. Returns None for unsupported types or on any failure —
    the frontend falls back to an icon."""
    try:
        if mime_type == "application/pdf":
            from pdf2image import convert_from_path

            pages = convert_from_path(source_path, dpi=100, first_page=1, last_page=1)
            if not pages:
                return None
            image = pages[0]
        elif mime_type.startswith("image/"):
            image = Image.open(source_path)
        else:
            return None

        image = image.convert("RGB")
        image.thumbnail((THUMBNAIL_MAX_SIZE, THUMBNAIL_MAX_SIZE))
        thumbnail_filename = f"{os.path.splitext(stored_filename)[0]}.jpg"
        image.save(thumbnail_path(thumbnail_filename), "JPEG", quality=80)
        return thumbnail_filename
    except Exception:
        return None


def delete_thumbnail(thumbnail_filename: str | None) -> None:
    if not thumbnail_filename:
        return
    path = thumbnail_path(thumbnail_filename)
    if os.path.exists(path):
        os.remove(path)
