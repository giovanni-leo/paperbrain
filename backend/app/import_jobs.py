import threading
import uuid

JOBS: dict[str, dict] = {}
_lock = threading.Lock()


def create_job() -> str:
    job_id = uuid.uuid4().hex
    with _lock:
        JOBS[job_id] = {
            "status": "pending",
            "total": 0,
            "processed": 0,
            "documents_created": 0,
            "notes_created": 0,
            "skipped": 0,
            "errors": [],
        }
    return job_id


def get_job(job_id: str) -> dict | None:
    with _lock:
        job = JOBS.get(job_id)
        return dict(job) if job else None


def update_job(job_id: str, **fields) -> None:
    with _lock:
        if job_id in JOBS:
            JOBS[job_id].update(fields)


def increment(job_id: str, **deltas) -> None:
    with _lock:
        job = JOBS.get(job_id)
        if not job:
            return
        for key, delta in deltas.items():
            job[key] = job.get(key, 0) + delta


def add_error(job_id: str, message: str, limit: int = 50) -> None:
    with _lock:
        job = JOBS.get(job_id)
        if not job:
            return
        job["errors"] = (job["errors"] + [message])[-limit:]
