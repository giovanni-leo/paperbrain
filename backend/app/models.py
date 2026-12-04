import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


document_tags = Table(
    "document_tags",
    Base.metadata,
    Column("document_id", String, ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", String, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

note_tags = Table(
    "note_tags",
    Base.metadata,
    Column("note_id", String, ForeignKey("notes.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", String, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

note_documents = Table(
    "note_documents",
    Base.metadata,
    Column("note_id", String, ForeignKey("notes.id", ondelete="CASCADE"), primary_key=True),
    Column("document_id", String, ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True),
)


def gen_id() -> str:
    return uuid.uuid4().hex


class Notebook(Base):
    __tablename__ = "notebooks"

    id = Column(String, primary_key=True, default=gen_id)
    name = Column(String, nullable=False, unique=True)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    documents = relationship("Document", back_populates="notebook")
    notes = relationship("Note", back_populates="notebook")


class Tag(Base):
    __tablename__ = "tags"

    id = Column(String, primary_key=True, default=gen_id)
    name = Column(String, nullable=False, unique=True)
    color = Column(String, nullable=True)

    documents = relationship("Document", secondary=document_tags, back_populates="tags")
    notes = relationship("Note", secondary=note_tags, back_populates="tags")


class Document(Base):
    __tablename__ = "documents"

    id = Column(String, primary_key=True, default=gen_id)
    title = Column(String, nullable=False)
    original_filename = Column(String, nullable=False)
    stored_filename = Column(String, nullable=False, unique=True)
    mime_type = Column(String, nullable=False)
    file_size = Column(Integer, nullable=False)
    checksum = Column(String, nullable=False)
    # Populated by a future OCR/indexing stage; searchable even before that stage exists.
    content_text = Column(Text, nullable=True)
    notebook_id = Column(String, ForeignKey("notebooks.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    notebook = relationship("Notebook", back_populates="documents")
    tags = relationship("Tag", secondary=document_tags, back_populates="documents")
    notes = relationship("Note", back_populates="document")


class Note(Base):
    __tablename__ = "notes"

    id = Column(String, primary_key=True, default=gen_id)
    title = Column(String, nullable=False)
    body = Column(Text, nullable=False, default="")
    notebook_id = Column(String, ForeignKey("notebooks.id", ondelete="SET NULL"), nullable=True)
    document_id = Column(String, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    notebook = relationship("Notebook", back_populates="notes")
    document = relationship("Document", back_populates="notes")
    documents = relationship("Document", secondary=note_documents)
    tags = relationship("Tag", secondary=note_tags, back_populates="notes")
