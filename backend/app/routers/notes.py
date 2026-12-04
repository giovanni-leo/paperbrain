from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import require_auth

router = APIRouter(prefix="/api/notes", tags=["notes"], dependencies=[Depends(require_auth)])


def _tags_by_ids(db: Session, tag_ids: list[str]) -> list[models.Tag]:
    if not tag_ids:
        return []
    tags = db.query(models.Tag).filter(models.Tag.id.in_(tag_ids)).all()
    found_ids = {t.id for t in tags}
    missing = set(tag_ids) - found_ids
    if missing:
        raise HTTPException(status_code=404, detail=f"Unknown tag ids: {sorted(missing)}")
    return tags


def _documents_by_ids(db: Session, document_ids: list[str]) -> list[models.Document]:
    if not document_ids:
        return []
    documents = db.query(models.Document).filter(models.Document.id.in_(document_ids)).all()
    found_ids = {d.id for d in documents}
    missing = set(document_ids) - found_ids
    if missing:
        raise HTTPException(status_code=404, detail=f"Unknown document ids: {sorted(missing)}")
    return documents


@router.get("", response_model=list[schemas.NoteOut])
def list_notes(
    q: str | None = None,
    tag_id: str | None = None,
    notebook_id: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Note)
    if q:
        like = f"%{q}%"
        query = query.filter((models.Note.title.ilike(like)) | (models.Note.body.ilike(like)))
    if tag_id:
        query = query.filter(models.Note.tags.any(models.Tag.id == tag_id))
    if notebook_id:
        query = query.filter(models.Note.notebook_id == notebook_id)
    return query.order_by(models.Note.updated_at.desc()).all()


@router.post("", response_model=schemas.NoteOut, status_code=201)
def create_note(payload: schemas.NoteCreate, db: Session = Depends(get_db)):
    if payload.notebook_id and not db.get(models.Notebook, payload.notebook_id):
        raise HTTPException(status_code=404, detail="Notebook not found")
    if payload.document_id and not db.get(models.Document, payload.document_id):
        raise HTTPException(status_code=404, detail="Document not found")

    note = models.Note(
        title=payload.title,
        body=payload.body,
        notebook_id=payload.notebook_id,
        document_id=payload.document_id,
        tags=_tags_by_ids(db, payload.tag_ids),
        documents=_documents_by_ids(db, payload.document_ids),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.get("/{note_id}", response_model=schemas.NoteOut)
def get_note(note_id: str, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


@router.patch("/{note_id}", response_model=schemas.NoteOut)
def update_note(note_id: str, payload: schemas.NoteUpdate, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    if payload.title is not None:
        note.title = payload.title
    if payload.body is not None:
        note.body = payload.body
    if payload.notebook_id is not None:
        if payload.notebook_id and not db.get(models.Notebook, payload.notebook_id):
            raise HTTPException(status_code=404, detail="Notebook not found")
        note.notebook_id = payload.notebook_id or None
    if payload.document_id is not None:
        if payload.document_id and not db.get(models.Document, payload.document_id):
            raise HTTPException(status_code=404, detail="Document not found")
        note.document_id = payload.document_id or None
    if payload.tag_ids is not None:
        note.tags = _tags_by_ids(db, payload.tag_ids)
    if payload.document_ids is not None:
        note.documents = _documents_by_ids(db, payload.document_ids)

    db.commit()
    db.refresh(note)
    return note


@router.delete("/{note_id}", status_code=204)
def delete_note(note_id: str, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    db.delete(note)
    db.commit()
