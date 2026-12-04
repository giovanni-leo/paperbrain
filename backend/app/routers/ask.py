from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import schemas
from ..ask import AskFailed, AskUnavailable, ask, is_enabled
from ..database import get_db
from ..security import require_auth

router = APIRouter(prefix="/api/ask", tags=["ask"], dependencies=[Depends(require_auth)])


@router.get("/config", response_model=schemas.AskConfig)
def ask_config():
    return schemas.AskConfig(enabled=is_enabled())


@router.post("", response_model=schemas.AskResponse)
def ask_question(payload: schemas.AskRequest, db: Session = Depends(get_db)):
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Domanda vuota")
    try:
        return ask(db, question, payload.tag_id)
    except AskUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except AskFailed as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
