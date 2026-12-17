"""WhatsApp para onde vão os relatos de problema do app. O admin define em Ajustes."""
import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin, require_any
from database import get_db
from models import AppConfig
from schemas import ContatoIn

router = APIRouter()
CHAVE = "contato_whatsapp"


def normalizar_numero(texto: str) -> str:
    """Só números, com o 55 na frente (formato do link wa.me). Vazio = sem contato."""
    n = re.sub(r"\D", "", texto).lstrip("0")
    if len(n) in (10, 11):
        n = "55" + n
    if n and not (n.startswith("55") and len(n) in (12, 13)):
        raise HTTPException(400, "Número inválido. Use o DDD e o número.")
    return n


@router.get("/contato")
def get_contato(db: Session = Depends(get_db), _=Depends(require_any)):
    """Só para quem já entrou: o número não fica aberto na internet."""
    cfg = db.query(AppConfig).filter(AppConfig.key == CHAVE).first()
    return {"whatsapp": cfg.value if cfg else ""}


@router.put("/contato")
def put_contato(body: ContatoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    numero = normalizar_numero(body.whatsapp)
    cfg = db.query(AppConfig).filter(AppConfig.key == CHAVE).first()
    if cfg:
        cfg.value = numero
    else:
        db.add(AppConfig(key=CHAVE, value=numero))
    db.commit()
    return {"whatsapp": numero}
