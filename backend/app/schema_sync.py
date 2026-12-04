import logging

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger("schema_sync")


def sync_missing_columns(engine: Engine, metadata) -> None:
    """This project has no Alembic, so `Base.metadata.create_all()` creates
    missing tables but never touches a table that already exists — an
    additive model change (new column) silently does nothing in production
    until something crashes. Compare each mapped table against what's
    actually in the database and ALTER TABLE ADD COLUMN for anything new."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    with engine.begin() as conn:
        for table in metadata.sorted_tables:
            if table.name not in existing_tables:
                continue
            existing_columns = {c["name"] for c in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing_columns:
                    continue
                if not column.nullable and column.default is None and column.server_default is None:
                    logger.warning(
                        "Skipping auto-add of %s.%s: not nullable and no default",
                        table.name,
                        column.name,
                    )
                    continue
                col_type = column.type.compile(dialect=engine.dialect)
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}'))
                logger.warning("Added missing column %s.%s", table.name, column.name)
