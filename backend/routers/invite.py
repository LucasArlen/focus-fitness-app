from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from auth import require_admin
from database import get_db
from models import AppConfig
from admin_auth import exigir_senha
from convite import confere, gerar_codigo
from schemas import SenhaIn

router = APIRouter()


def _get_or_create_code(db: Session) -> str:
    cfg = db.query(AppConfig).filter(AppConfig.key == "invite_code").first()
    if cfg:
        return cfg.value
    code = gerar_codigo()
    db.add(AppConfig(key="invite_code", value=code))
    db.commit()
    return code


@router.get("/invite")
def get_invite(db: Session = Depends(get_db), _=Depends(require_admin)):
    return {"code": _get_or_create_code(db)}


@router.post("/invite/regenerate")
def regenerate_invite(body: SenhaIn, request: Request, db: Session = Depends(get_db), _=Depends(require_admin)):
    exigir_senha(db, request, body.senha)
    new_code = gerar_codigo()
    cfg = db.query(AppConfig).filter(AppConfig.key == "invite_code").first()
    if cfg:
        while confere(new_code, cfg.value):
            new_code = gerar_codigo()
        cfg.value = new_code
    else:
        db.add(AppConfig(key="invite_code", value=new_code))
    db.commit()
    return {"code": new_code}
