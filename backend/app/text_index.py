import logging
import os
import re
import subprocess
import tempfile
import threading

from PIL import Image
from sqlalchemy import text

from . import models
from .config import settings
from .database import SessionLocal, engine
from .storage import file_path

logger = logging.getLogger("text_index")

STATUS_PENDING = "pending"
STATUS_PROCESSING = "processing"
STATUS_DONE = "done"
STATUS_FAILED = "failed"

# A page with fewer visible characters than this is treated as a scan.
MIN_DIGITAL_PAGE_CHARS = 30
OCR_DPI = 300
MAX_OCR_PAGES = 50
# tsvector is capped at 1MB; stay well below it.
MAX_TEXT_CHARS = 300_000
SUBPROCESS_TIMEOUT = 300

_TESSERACT_NATIVE = {"image/png", "image/jpeg", "image/tiff", "image/bmp"}

_wake = threading.Event()
_worker_started = False


def _run(cmd: list[str]) -> str:
    # Low priority and a single OCR thread so indexing never starves the web app.
    env = {**os.environ, "OMP_THREAD_LIMIT": "1"}
    result = subprocess.run(
        ["nice", "-n", "15", *cmd],
        capture_output=True,
        env=env,
        timeout=SUBPROCESS_TIMEOUT,
        check=True,
    )
    return result.stdout.decode("utf-8", errors="replace")


def _ocr(image_path: str) -> str:
    return _run(["tesseract", image_path, "stdout", "-l", settings.ocr_languages])


def _ocr_pdf_page(path: str, page: int, workdir: str) -> str:
    prefix = os.path.join(workdir, f"p{page}")
    _run(["pdftoppm", "-r", str(OCR_DPI), "-gray", "-png", "-singlefile", "-f", str(page), "-l", str(page), path, prefix])
    return _ocr(f"{prefix}.png")


def _extract_pdf(path: str) -> str:
    pages = _run(["pdftotext", "-enc", "UTF-8", path, "-"]).split("\f")
    if pages and not pages[-1].strip():
        pages.pop()

    ocr_count = 0
    with tempfile.TemporaryDirectory() as workdir:
        for i, page_text in enumerate(pages, 1):
            if len(re.sub(r"\s", "", page_text)) >= MIN_DIGITAL_PAGE_CHARS or ocr_count >= MAX_OCR_PAGES:
                continue
            pages[i - 1] = _ocr_pdf_page(path, i, workdir)
            ocr_count += 1
    return "\n".join(pages)


def _extract_image(path: str, mime: str) -> str:
    if mime in _TESSERACT_NATIVE:
        return _ocr(path)
    with tempfile.TemporaryDirectory() as workdir:
        converted = os.path.join(workdir, "image.png")
        Image.open(path).convert("RGB").save(converted, "PNG")
        return _ocr(converted)


def extract_text(path: str, mime: str) -> str:
    if mime == "application/pdf":
        raw = _extract_pdf(path)
    elif mime.startswith("image/"):
        raw = _extract_image(path, mime)
    elif mime.startswith("text/"):
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            raw = f.read(MAX_TEXT_CHARS * 2)
    else:
        return ""
    cleaned = re.sub(r"\s+", " ", raw.replace("\x00", " ")).strip()
    return cleaned[:MAX_TEXT_CHARS]


def notify() -> None:
    _wake.set()


def _process_next() -> bool:
    db = SessionLocal()
    try:
        doc = (
            db.query(models.Document)
            .filter(models.Document.text_status == STATUS_PENDING)
            .order_by(models.Document.created_at)
            .first()
        )
        if doc is None:
            return False
        doc_id, stored_filename, mime = doc.id, doc.stored_filename, doc.mime_type
        doc.text_status = STATUS_PROCESSING
        db.commit()
    finally:
        db.close()

    try:
        content, status = extract_text(file_path(stored_filename), mime), STATUS_DONE
    except Exception as exc:
        logger.warning("Text extraction failed for %s: %s", doc_id, exc)
        content, status = None, STATUS_FAILED

    db = SessionLocal()
    try:
        db.query(models.Document).filter(models.Document.id == doc_id).update(
            {
                models.Document.content_text: content,
                models.Document.text_status: status,
                models.Document.updated_at: models.Document.updated_at,
            },
            synchronize_session=False,
        )
        db.commit()
    finally:
        db.close()
    return True


def _worker_loop() -> None:
    while True:
        try:
            if _process_next():
                continue
        except Exception:
            logger.exception("Indexing worker error")
        _wake.wait(timeout=30)
        _wake.clear()


def start_worker() -> None:
    global _worker_started
    if _worker_started:
        return
    _worker_started = True
    with engine.begin() as conn:
        # Documents from before indexing existed, or interrupted by a restart.
        conn.execute(
            text("UPDATE documents SET text_status = :pending WHERE text_status IS NULL OR text_status = :processing"),
            {"pending": STATUS_PENDING, "processing": STATUS_PROCESSING},
        )
    threading.Thread(target=_worker_loop, name="text-index", daemon=True).start()
