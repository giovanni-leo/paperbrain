import logging
import re

from sqlalchemy import func, inspect, literal_column, or_, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Query, Session

from . import models

logger = logging.getLogger("search")

_UNACCENT_CONFIG = "paperbrain_it"
_fts_config = "italian"

SEARCH_VECTOR = literal_column("documents.search_vector")


def _is_postgres(bind) -> bool:
    return bind.dialect.name == "postgresql"


def setup_search(engine: Engine) -> None:
    """Postgres full-text search over title, filename and extracted text.
    search_vector is a generated column, so the database keeps it current on
    every insert/update without any application code."""
    global _fts_config
    if not _is_postgres(engine):
        return

    with engine.begin() as conn:
        has_config = conn.execute(
            text("SELECT 1 FROM pg_ts_config WHERE cfgname = :name"), {"name": _UNACCENT_CONFIG}
        ).first()
        if not has_config:
            try:
                with conn.begin_nested():
                    conn.execute(text("CREATE EXTENSION IF NOT EXISTS unaccent"))
                    conn.execute(text(f"CREATE TEXT SEARCH CONFIGURATION {_UNACCENT_CONFIG} (COPY = italian)"))
                    conn.execute(
                        text(
                            f"ALTER TEXT SEARCH CONFIGURATION {_UNACCENT_CONFIG} "
                            "ALTER MAPPING FOR hword, hword_part, word WITH unaccent, italian_stem"
                        )
                    )
                has_config = True
            except Exception as exc:
                logger.warning("unaccent unavailable, search will be accent-sensitive: %s", exc)

        columns = {c["name"] for c in inspect(conn).get_columns("documents")}
        if "search_vector" not in columns:
            config = _UNACCENT_CONFIG if has_config else "italian"
            # Punctuation becomes spaces so "2024-117" or "4521/B" index as
            # separate numbers/words instead of "-117" or a file path.
            conn.execute(
                text(
                    "ALTER TABLE documents ADD COLUMN search_vector tsvector GENERATED ALWAYS AS ("
                    f"to_tsvector('{config}'::regconfig, regexp_replace("
                    "coalesce(title, '') || ' ' || coalesce(original_filename, '') || ' ' || "
                    "coalesce(content_text, ''), '[[:punct:]]', ' ', 'g'))) STORED"
                )
            )
        conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_documents_search_vector ON documents USING GIN (search_vector)")
        )

    _fts_config = _UNACCENT_CONFIG if has_config else "italian"


def _prefix_tsquery(q: str) -> str | None:
    # Every word must match, each as a prefix, so results update while typing.
    words = re.findall(r"[^\W_]+", q)
    return " & ".join(f"{w}:*" for w in words) or None


def apply_search(query: Query, db: Session, q: str) -> Query:
    like = f"%{q}%"
    title_match = or_(models.Document.title.ilike(like), models.Document.original_filename.ilike(like))

    if not _is_postgres(db.get_bind()):
        return query.filter(or_(title_match, models.Document.content_text.ilike(like))).order_by(
            models.Document.created_at.desc()
        )

    tsquery_text = _prefix_tsquery(q)
    if tsquery_text is None:
        return query.filter(title_match).order_by(models.Document.created_at.desc())

    tsquery = func.to_tsquery(_fts_config, tsquery_text)
    return query.filter(or_(SEARCH_VECTOR.op("@@")(tsquery), title_match)).order_by(
        func.ts_rank(SEARCH_VECTOR, tsquery).desc(), models.Document.created_at.desc()
    )


def _any_terms_tsquery(terms: list[str]) -> str | None:
    parts = []
    for term in terms:
        words = [w for w in re.findall(r"[^\W_]+", term) if len(w) >= 2]
        if words:
            parts.append("(" + " & ".join(f"{w}:*" for w in words) + ")")
    return " | ".join(parts) or None


def find_by_terms(query: Query, db: Session, terms: list[str], limit: int) -> list[models.Document]:
    """Documents matching any of the terms, best matches first."""
    if not _is_postgres(db.get_bind()):
        conds = [
            col.ilike(f"%{t}%")
            for t in terms
            for col in (models.Document.title, models.Document.original_filename, models.Document.content_text)
        ]
        return query.filter(or_(*conds)).order_by(models.Document.created_at.desc()).limit(limit).all() if conds else []

    tsquery_text = _any_terms_tsquery(terms)
    if tsquery_text is None:
        return []
    tsquery = func.to_tsquery(_fts_config, tsquery_text)
    return (
        query.filter(SEARCH_VECTOR.op("@@")(tsquery))
        .order_by(func.ts_rank(SEARCH_VECTOR, tsquery).desc(), models.Document.created_at.desc())
        .limit(limit)
        .all()
    )
