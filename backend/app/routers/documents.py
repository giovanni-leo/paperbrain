from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..search import apply_search
from ..security import require_auth
from ..storage import delete_file, file_path, save_upload_file
from ..text_index import STATUS_DONE, STATUS_FAILED, notify
from ..thumbnails import delete_thumbnail, generate_thumbnail, thumbnail_path

router = APIRouter(prefix="/api/documents", tags=["documents"], dependencies=[Depends(require_auth)])


def _tags_by_ids(db: Session, tag_ids: list[str]) -> list[models.Tag]:
    if not tag_ids:
        return []
    tags = db.query(models.Tag).filter(models.Tag.id.in_(tag_ids)).all()
    found_ids = {t.id for t in tags}
    missing = set(tag_ids) - found_ids
    if missing:
        raise HTTPException(status_code=404, detail=f"Unknown tag ids: {sorted(missing)}")
    return tags


def _tag_and_descendant_ids(db: Session, tag_id: str) -> set[str]:
    children_by_parent: dict[str | None, list[str]] = {}
    for tid, pid in db.query(models.Tag.id, models.Tag.parent_id).all():
        children_by_parent.setdefault(pid, []).append(tid)

    result = {tag_id}
    stack = [tag_id]
    while stack:
        for child_id in children_by_parent.get(stack.pop(), []):
            if child_id not in result:
                result.add(child_id)
                stack.append(child_id)
    return result


@router.get("", response_model=list[schemas.DocumentOut])
def list_documents(
    q: str | None = None,
    tag_id: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Document)
    if tag_id:
        # Searching inside a tag also covers its descendants; a plain tag
        # click shows only that tag's own documents.
        tag_ids = _tag_and_descendant_ids(db, tag_id) if q else {tag_id}
        query = query.filter(models.Document.tags.any(models.Tag.id.in_(tag_ids)))
    if q:
        return apply_search(query, db, q).all()
    return query.order_by(models.Document.created_at.desc()).all()


@router.get("/indexing-status", response_model=schemas.IndexingStatus)
def indexing_status(db: Session = Depends(get_db)):
    counts = dict(
        db.query(models.Document.text_status, func.count()).group_by(models.Document.text_status).all()
    )
    done = counts.pop(STATUS_DONE, 0)
    failed = counts.pop(STATUS_FAILED, 0)
    return schemas.IndexingStatus(pending=sum(counts.values()), done=done, failed=failed)


@router.post("", response_model=schemas.DocumentOut, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    title: str | None = Form(None),
    tag_ids: str | None = Form(None),
    db: Session = Depends(get_db),
):
    parsed_tag_ids = [t for t in (tag_ids or "").split(",") if t]
    tags = _tags_by_ids(db, parsed_tag_ids)

    stored_filename, size, checksum = save_upload_file(file)
    mime_type = file.content_type or "application/octet-stream"
    thumbnail_filename = generate_thumbnail(stored_filename, mime_type, file_path(stored_filename))

    document = models.Document(
        title=title or file.filename or "Untitled",
        original_filename=file.filename or stored_filename,
        stored_filename=stored_filename,
        mime_type=mime_type,
        file_size=size,
        checksum=checksum,
        thumbnail_filename=thumbnail_filename,
        tags=tags,
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    notify()
    return document


@router.get("/{document_id}", response_model=schemas.DocumentOut)
def get_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(models.Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


@router.get("/{document_id}/file")
def download_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(models.Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return FileResponse(
        file_path(document.stored_filename),
        media_type=document.mime_type,
        filename=document.original_filename,
    )


@router.get("/{document_id}/thumbnail")
def download_thumbnail(document_id: str, db: Session = Depends(get_db)):
    document = db.get(models.Document, document_id)
    if not document or not document.thumbnail_filename:
        raise HTTPException(status_code=404, detail="No thumbnail for this document")
    return FileResponse(thumbnail_path(document.thumbnail_filename), media_type="image/jpeg")


@router.patch("/{document_id}", response_model=schemas.DocumentOut)
def update_document(document_id: str, payload: schemas.DocumentUpdate, db: Session = Depends(get_db)):
    document = db.get(models.Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    if payload.title is not None:
        document.title = payload.title
    if payload.tag_ids is not None:
        document.tags = _tags_by_ids(db, payload.tag_ids)

    db.commit()
    db.refresh(document)
    return document


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(models.Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    delete_file(document.stored_filename)
    delete_thumbnail(document.thumbnail_filename)
    db.delete(document)
    db.commit()
