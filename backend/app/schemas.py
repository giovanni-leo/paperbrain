from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    color: str | None = None
    parent_id: str | None = None
    item_count: int = 0


class TagCreate(BaseModel):
    name: str
    color: str | None = None
    parent_id: str | None = None


class TagUpdate(BaseModel):
    name: str | None = None
    color: str | None = None
    parent_id: str | None = None


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    original_filename: str
    mime_type: str
    file_size: int
    created_at: datetime
    updated_at: datetime
    text_status: str | None = None
    tags: list[TagOut] = []


class IndexingStatus(BaseModel):
    pending: int
    done: int
    failed: int


class AskRequest(BaseModel):
    question: str
    tag_id: str | None = None


class AskResponse(BaseModel):
    answer: str
    documents: list[DocumentOut]
    documents_read: int
    scope_tags: list[str]


class AskConfig(BaseModel):
    enabled: bool


class DocumentUpdate(BaseModel):
    title: str | None = None
    tag_ids: list[str] | None = None
