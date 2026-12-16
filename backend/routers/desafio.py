import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin
from tempo import hoje as hoje_academia
from database import get_db
from models import Desafio, Pontuacao, Treino
from schemas import DesafioOut, PontuacaoIn, PontuacaoOut
from nomes import aluno_por_id, achar_aluno, chave_nome, limpar_nome
import notificacoes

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
    if aluno and not aluno.sexo and body.sexo:
        aluno.sexo = body.sexo

    existente = next(
        (p for p in desafio.pontuacoes
         if (aluno and p.aluno_id == aluno.id) or (not aluno and not p.aluno_id and chave_nome(p.aluno_nome) == chave)),
        None,
    )
    if existente:
        existente.valor = body.valor
        existente.aluno_id = aluno.id if aluno else None
        existente.aluno_nome = nome
        if not aluno:
            existente.sexo_visitante = body.sexo or existente.sexo_visitante
        db.commit()
        db.refresh(existente)
        # sem notificação a cada lançamento (era spam): o resultado vai quando o ranking fecha
        return existente

    p = Pontuacao(
        desafio_id=desafio_id,
        aluno_id=aluno.id if aluno else None,
        aluno_nome=nome,
        valor=body.valor,
        sexo_visitante=None if aluno else body.sexo,
        ordem=len(desafio.pontuacoes) + 1,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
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

    # resultado pessoal para quem participou; pódio para os demais
    notificacoes.ranking_fechado(db, desafio)

    return {"ok": True}
