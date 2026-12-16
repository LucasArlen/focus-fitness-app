from sqlalchemy.dialects.sqlite import insert

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin
from tempo import hoje as hoje_academia
from database import get_db
from models import Aluno, Presenca, Treino
from nomes import aluno_por_id, achar_aluno

router = APIRouter()


def _treino_hoje(db: Session) -> Treino:
    t = db.query(Treino).filter(Treino.data == hoje_academia()).first()
    if not t:
        raise HTTPException(404, "Nenhum treino hoje")
    return t


@router.get("/treino/hoje/presencas")
def get_presencas(db: Session = Depends(get_db)):
    """Retorna lista de presenças confirmadas hoje (público)."""
    try:
        treino = _treino_hoje(db)
    except HTTPException:
        return {"nomes": [], "total": 0}
    ps = db.query(Presenca).filter(Presenca.treino_id == treino.id).all()
    return {"nomes": [p.aluno_nome for p in ps], "total": len(ps)}


@router.get("/treino/hoje/chamada")
def get_chamada(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: retorna todos os alunos com flag de presença e ordem de chegada."""
    alunos = db.query(Aluno).order_by(Aluno.nome).all()
    ordem_chegada = {}   # aluno_id → posição de chegada (1-based)
    try:
        treino = _treino_hoje(db)
        ps = (db.query(Presenca)
              .filter(Presenca.treino_id == treino.id, Presenca.aluno_id.isnot(None))
              .order_by(Presenca.criado_em)
              .all())
        ordem_chegada = {p.aluno_id: i + 1 for i, p in enumerate(ps)}
    except HTTPException:
        pass
    return [
        {
            "aluno_id": a.id,
            "nome": a.nome,
            "apelido": a.apelido,
            "sexo": a.sexo,
            "presente": a.id in ordem_chegada,
            "ordem_chegada": ordem_chegada.get(a.id),
        }
        for a in alunos
    ]


def _aluno_ou_404(db: Session, nome: str) -> Aluno:
    aluno = achar_aluno(db, nome)
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    return aluno


@router.post("/treino/hoje/presenca/{nome}")
def marcar(nome: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: marca presença de um aluno específico (pelo cadastro)."""
    return marcar_id(_aluno_ou_404(db, nome).id, db)


@router.post("/treino/hoje/presenca/id/{aluno_id}")
def marcar_id(aluno_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    treino = _treino_hoje(db)
    aluno = aluno_por_id(db, aluno_id)
    db.execute(insert(Presenca).values(treino_id=treino.id, aluno_id=aluno.id,
                                       aluno_nome=aluno.nome).on_conflict_do_nothing(
                                           index_elements=["aluno_id", "treino_id"]))
    db.commit()
    return {"ok": True, "nome": aluno.nome, "presente": True}


@router.delete("/treino/hoje/presenca/{nome}")
def desmarcar(nome: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    return desmarcar_id(_aluno_ou_404(db, nome).id, db)


@router.delete("/treino/hoje/presenca/id/{aluno_id}")
def desmarcar_id(aluno_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    aluno = aluno_por_id(db, aluno_id)
    treino = _treino_hoje(db)
    db.query(Presenca).filter(Presenca.treino_id == treino.id, Presenca.aluno_id == aluno.id).delete()
    db.commit()
    return {"ok": True, "nome": aluno.nome, "presente": False}
