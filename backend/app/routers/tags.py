from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import require_auth

router = APIRouter(prefix="/api/tags", tags=["tags"], dependencies=[Depends(require_auth)])


def _assert_no_cycle(db: Session, tag_id: str, new_parent_id: str) -> None:
    """A tag can't become its own ancestor — walk up from the proposed
    parent and make sure we never hit the tag itself."""
    current_id = new_parent_id
    seen = set()
    while current_id:
        if current_id == tag_id:
            raise HTTPException(status_code=400, detail="A tag can't be its own ancestor")
        if current_id in seen:
            break  # already-broken data elsewhere; don't loop forever
        seen.add(current_id)
        parent = db.get(models.Tag, current_id)
        current_id = parent.parent_id if parent else None


def _with_item_counts(db: Session, tags: list[models.Tag]) -> list[dict]:
    if not tags:
        return []
    tag_ids = [t.id for t in tags]
    doc_counts = dict(
        db.query(models.document_tags.c.tag_id, func.count(models.document_tags.c.document_id))
        .filter(models.document_tags.c.tag_id.in_(tag_ids))
        .group_by(models.document_tags.c.tag_id)
        .all()
    )
    note_counts = dict(
        db.query(models.note_tags.c.tag_id, func.count(models.note_tags.c.note_id))
        .filter(models.note_tags.c.tag_id.in_(tag_ids))
        .group_by(models.note_tags.c.tag_id)
        .all()
    )
    return [
        {
            "id": t.id,
            "name": t.name,
            "color": t.color,
            "parent_id": t.parent_id,
            "item_count": doc_counts.get(t.id, 0) + note_counts.get(t.id, 0),
        }
        for t in tags
    ]


@router.get("", response_model=list[schemas.TagOut])
def list_tags(db: Session = Depends(get_db)):
    tags = db.query(models.Tag).order_by(models.Tag.name).all()
    return _with_item_counts(db, tags)


@router.post("", response_model=schemas.TagOut, status_code=201)
def create_tag(payload: schemas.TagCreate, db: Session = Depends(get_db)):
    existing = db.query(models.Tag).filter(models.Tag.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Tag already exists")
    if payload.parent_id and not db.get(models.Tag, payload.parent_id):
        raise HTTPException(status_code=404, detail="Parent tag not found")
    tag = models.Tag(name=payload.name, color=payload.color, parent_id=payload.parent_id)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return _with_item_counts(db, [tag])[0]


@router.patch("/{tag_id}", response_model=schemas.TagOut)
def update_tag(tag_id: str, payload: schemas.TagUpdate, db: Session = Depends(get_db)):
    tag = db.get(models.Tag, tag_id)
    if not tag:
        raise HTTPException(status_code=404, detail="Tag not found")

    if payload.name is not None:
        existing = db.query(models.Tag).filter(models.Tag.name == payload.name, models.Tag.id != tag_id).first()
        if existing:
            raise HTTPException(status_code=409, detail="Tag already exists")
        tag.name = payload.name
    if payload.color is not None:
        tag.color = payload.color or None
    if payload.parent_id is not None:
        new_parent_id = payload.parent_id or None
        if new_parent_id:
            if not db.get(models.Tag, new_parent_id):
                raise HTTPException(status_code=404, detail="Parent tag not found")
            _assert_no_cycle(db, tag_id, new_parent_id)
        tag.parent_id = new_parent_id

    db.commit()
    db.refresh(tag)
    return _with_item_counts(db, [tag])[0]


@router.delete("/{tag_id}", status_code=204)
def delete_tag(tag_id: str, db: Session = Depends(get_db)):
    tag = db.get(models.Tag, tag_id)
    if not tag:
        raise HTTPException(status_code=404, detail="Tag not found")
    db.delete(tag)
    db.commit()
