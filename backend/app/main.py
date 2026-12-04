from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import documents, imports, tags
from .schema_sync import sync_missing_columns
from .storage import ensure_upload_dir

app = FastAPI(title="Paperbrain", version="0.1.0")

origins = [o.strip() for o in settings.cors_origins.split(",")] if settings.cors_origins != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    ensure_upload_dir()
    Base.metadata.create_all(bind=engine)
    sync_missing_columns(engine, Base.metadata)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(documents.router)
app.include_router(tags.router)
app.include_router(imports.router)
