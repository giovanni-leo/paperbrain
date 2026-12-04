import os

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile

from .. import import_jobs
from ..config import settings
from ..enex_import import run_enex_import
from ..security import require_auth

router = APIRouter(prefix="/api/imports", tags=["imports"], dependencies=[Depends(require_auth)])

IMPORTS_DIR = os.path.join(settings.upload_dir, "_imports")


@router.post("/enex")
def start_enex_import(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    tag: str | None = Form(None),
):
    os.makedirs(IMPORTS_DIR, exist_ok=True)

    job_id = import_jobs.create_job()
    enex_path = os.path.join(IMPORTS_DIR, f"{job_id}.enex")
    with open(enex_path, "wb") as dest:
        while chunk := file.file.read(1024 * 1024):
            dest.write(chunk)

    background_tasks.add_task(run_enex_import, job_id, enex_path, tag)
    return {"job_id": job_id}


@router.get("/enex/{job_id}")
def get_enex_import_status(job_id: str):
    job = import_jobs.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Import job not found")
    return {"job_id": job_id, **job}
