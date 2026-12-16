import datetime

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from auth import require_admin
from database import get_db
from models import AcademiaStatus
from schemas import StatusIn, StatusOut
from tempo import FUSO, agora

router = APIRouter()

VALORES_VALIDOS = {"fechado", "vazio", "tranquilo", "cheio", "lotado"}

# "Cheia agora" só vale por um tempo: se ninguém atualizar, o status sai do ar.
VALIDADE = datetime.timedelta(hours=2)


def _expira_em(status: str, atualizado: datetime.datetime) -> datetime.datetime:
    if status == "fechado":      # fechada vale até o fim do dia
        amanha = atualizado.date() + datetime.timedelta(days=1)
        return datetime.datetime.combine(amanha, datetime.time(), tzinfo=FUSO)
    return atualizado + VALIDADE


def _saida(row: AcademiaStatus) -> StatusOut:
    atualizado = expira = None
    if row.atualizado_em:
        atualizado = row.atualizado_em.replace(tzinfo=datetime.timezone.utc).astimezone(FUSO)
        expira = _expira_em(row.status, atualizado)
    vigente = expira is not None and agora() < expira
    return StatusOut(
        ativo=bool(row.ativo) and vigente,
        status=row.status,
        atualizado_em=atualizado,
        expira_em=expira,
        expirado=bool(row.ativo) and not vigente,
    )


def _get_or_create(db: Session) -> AcademiaStatus:
    row = db.get(AcademiaStatus, 1)
    if not row:
        row = AcademiaStatus(id=1, ativo=False, status="fechado")
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/academia/status", response_model=StatusOut)
def get_status(db: Session = Depends(get_db)):
    return _saida(_get_or_create(db))


@router.put("/academia/status", response_model=StatusOut)
def set_status(body: StatusIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    if body.status not in VALORES_VALIDOS:
        body.status = "fechado"
    row = _get_or_create(db)
    row.ativo = body.ativo
    row.status = body.status
    row.atualizado_em = agora().astimezone(datetime.timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(row)
    return _saida(row)
