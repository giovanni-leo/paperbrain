from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    color: str | None = None


class TagCreate(BaseModel):
    name: str
    color: str | None = None


class NotebookOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str | None = None
    created_at: datetime


class NotebookCreate(BaseModel):
    name: str
    description: str | None = None


class NotebookUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    original_filename: str
    mime_type: str
    file_size: int
    notebook_id: str | None = None
    created_at: datetime
    updated_at: datetime
    tags: list[TagOut] = []


class DocumentUpdate(BaseModel):
    title: str | None = None
    notebook_id: str | None = None
    tag_ids: list[str] | None = None


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    body: str
    notebook_id: str | None = None
    document_id: str | None = None
    created_at: datetime
    updated_at: datetime
    tags: list[TagOut] = []
    documents: list[DocumentOut] = []


class NoteCreate(BaseModel):
    title: str
    body: str = ""
    notebook_id: str | None = None
    document_id: str | None = None
    tag_ids: list[str] = []
    document_ids: list[str] = []


class NoteUpdate(BaseModel):
    title: str | None = None
    body: str | None = None
    notebook_id: str | None = None
    document_id: str | None = None
    tag_ids: list[str] | None = None
    document_ids: list[str] | None = None
