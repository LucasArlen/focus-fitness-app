import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin, require_any
from tempo import hoje as hoje_academia
from database import get_db
from models import Aluno, Aviso, Confirmacao
from schemas import AvisoIn, AvisoOut
import notificacoes
import fotos

router = APIRouter()


def _ativos(db: Session):
    hoje = hoje_academia()
    return db.query(Aviso).filter(Aviso.expira_em >= hoje).order_by(Aviso.criado_em.desc()).all()


@router.get("/avisos", response_model=list[AvisoOut])
def listar_avisos(db: Session = Depends(get_db)):
    return _ativos(db)


@router.post("/avisos", response_model=AvisoOut)
def criar_aviso(body: AvisoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    if body.categoria not in ("aviso", "evento", "feriado"):
        raise HTTPException(400, "Categoria inválida")
    aviso = Aviso(
        titulo=body.titulo.strip(),
        corpo=body.corpo,
        foto=fotos.salvar(body.foto),
        categoria=body.categoria,
        data_evento=body.data_evento,
        expira_em=body.expira_em,
    )
    db.add(aviso)
    db.commit()
    db.refresh(aviso)

    notificacoes.aviso_criado(db, aviso)

    return aviso


@router.delete("/avisos/{aviso_id}")
def deletar_aviso(aviso_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    aviso = db.get(Aviso, aviso_id)
    if not aviso:
        raise HTTPException(404, "Aviso não encontrado")
    fotos.apagar(aviso.foto)
    db.delete(aviso)
    db.commit()
    return {"ok": True}


@router.post("/avisos/{aviso_id}/confirmar")
def confirmar(aviso_id: int, db: Session = Depends(get_db), user=Depends(require_any)):
    if user.get("role") != "aluno":
        raise HTTPException(403, "Apenas alunos podem confirmar")
    aviso = db.get(Aviso, aviso_id)
    if not aviso or aviso.categoria != "evento":
        raise HTTPException(404, "Evento não encontrado")
    aluno = db.get(Aluno, int(user["sub"]))
    if not aluno:
        raise HTTPException(401, "Aluno não encontrado")
    existente = db.query(Confirmacao).filter(
        Confirmacao.aviso_id == aviso_id,
        Confirmacao.aluno_id == aluno.id,
    ).first()
    if existente:
        db.delete(existente)
        db.commit()
        return {"confirmado": False}
    db.add(Confirmacao(aviso_id=aviso_id, aluno_id=aluno.id, aluno_nome=aluno.nome))
    db.commit()
    return {"confirmado": True}
