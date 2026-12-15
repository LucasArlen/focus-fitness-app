import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin
from tempo import hoje as hoje_academia
from database import get_db
from models import Desafio, Pontuacao, Treino
from schemas import DesafioOut, PontuacaoIn, PontuacaoOut
from nomes import aluno_por_id, achar_aluno, chave_nome, limpar_nome
from routers.push import send_push_to_all

router = APIRouter()


def _desafio_hoje(db: Session) -> Desafio:
    treino = db.query(Treino).filter(Treino.data == hoje_academia()).first()
    if not treino or not treino.desafio:
        raise HTTPException(404, "Nenhum desafio para hoje")
    return treino.desafio


@router.get("/desafio/hoje", response_model=DesafioOut)
def get_desafio_hoje(db: Session = Depends(get_db)):
    return _desafio_hoje(db)


@router.post("/desafio/{desafio_id}/pontuacao", response_model=PontuacaoOut)
def add_pontuacao(desafio_id: int, body: PontuacaoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    desafio = db.get(Desafio, desafio_id)
    if not desafio:
        raise HTTPException(404, "Desafio não encontrado")

    # Liga ao cadastro pelo nome (sem acento/maiúscula); sem cadastro = visitante
    aluno = aluno_por_id(db, body.aluno_id) if body.aluno_id is not None else achar_aluno(db, body.aluno_nome)
    nome = aluno.nome if aluno else limpar_nome(body.aluno_nome)
    if not nome:
        raise HTTPException(400, "Informe o nome do aluno")
    chave = chave_nome(nome)

    existente = next(
        (p for p in desafio.pontuacoes
         if (aluno and p.aluno_id == aluno.id) or (not aluno and not p.aluno_id and chave_nome(p.aluno_nome) == chave)),
        None,
    )
    if existente:
        existente.valor = body.valor
        existente.aluno_id = aluno.id if aluno else None
        existente.aluno_nome = nome
        db.commit()
        db.refresh(existente)
        try:
            send_push_to_all(db, "🎯 Pontuação atualizada!", f"{nome}: {body.valor} — {desafio.nome}", tag="pontuacao")
        except Exception:
            pass
        return existente

    p = Pontuacao(
        desafio_id=desafio_id,
        aluno_id=aluno.id if aluno else None,
        aluno_nome=nome,
        valor=body.valor,
        ordem=len(desafio.pontuacoes) + 1,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    try:
        send_push_to_all(db, "🎯 Nova pontuação registrada!", f"{nome}: {body.valor} — {desafio.nome}", tag="pontuacao")
    except Exception:
        pass
    return p


@router.delete("/pontuacao/{pontuacao_id}")
def delete_pontuacao(pontuacao_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    p = db.get(Pontuacao, pontuacao_id)
    if not p:
        raise HTTPException(404, "Pontuação não encontrada")
    db.delete(p)
    db.commit()
    return {"ok": True}


@router.put("/desafio/{desafio_id}/fechar")
def fechar_desafio(desafio_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    desafio = db.get(Desafio, desafio_id)
    if not desafio:
        raise HTTPException(404, "Desafio não encontrado")
    desafio.fechado = True
    db.commit()

    ranking = sorted(
        desafio.pontuacoes,
        key=lambda p: float("".join(c for c in p.valor if c.isdigit() or c == ".") or "0"),
        reverse=True,
    )
    MEDALHAS = ["🥇", "🥈", "🥉"]
    podio = "  ".join(
        f"{MEDALHAS[i]} {p.aluno_nome.split()[0]} {p.valor}"
        for i, p in enumerate(ranking[:3])
    )
    send_push_to_all(db, "🏆 Ranking publicado!", f"{desafio.nome}\n{podio}", tag="ranking")

    return {"ok": True}
