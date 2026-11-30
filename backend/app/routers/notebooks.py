from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..security import require_auth

router = APIRouter(prefix="/api/notebooks", tags=["notebooks"], dependencies=[Depends(require_auth)])


@router.get("", response_model=list[schemas.NotebookOut])
def list_notebooks(db: Session = Depends(get_db)):
    return db.query(models.Notebook).order_by(models.Notebook.name).all()


@router.post("", response_model=schemas.NotebookOut, status_code=201)
def create_notebook(payload: schemas.NotebookCreate, db: Session = Depends(get_db)):
    existing = db.query(models.Notebook).filter(models.Notebook.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Notebook already exists")
    notebook = models.Notebook(name=payload.name, description=payload.description)
    db.add(notebook)
    db.commit()
    db.refresh(notebook)
    return notebook


@router.patch("/{notebook_id}", response_model=schemas.NotebookOut)
def update_notebook(notebook_id: str, payload: schemas.NotebookUpdate, db: Session = Depends(get_db)):
    notebook = db.get(models.Notebook, notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    if payload.name is not None:
        notebook.name = payload.name
    if payload.description is not None:
        notebook.description = payload.description
    db.commit()
    db.refresh(notebook)
    return notebook


@router.delete("/{notebook_id}", status_code=204)
def delete_notebook(notebook_id: str, db: Session = Depends(get_db)):
    notebook = db.get(models.Notebook, notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    db.delete(notebook)
    db.commit()
