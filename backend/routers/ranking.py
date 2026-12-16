import datetime
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from auth import require_any
from tempo import hoje as hoje_academia
from database import get_db
from models import Aluno, Desafio, Pontuacao, Treino
from schemas import RankingAnualItem, RankingMensalItem, EvolucaoItem
from valores import valor_numerico
from nomes import aluno_por_id, achar_aluno, chave_nome, limpar_nome

router = APIRouter()


def _num(valor: str) -> float:
    """Extrai o número de um valor texto como '87rpt', '45kg', '300'."""
    return valor_numerico(valor)


def _agrupar(pontuacoes, db: Session) -> list[dict]:
    """Soma por aluno do cadastro (aluno_id); visitantes sem cadastro agrupam pelo nome."""
    ids = {p.aluno_id for p in pontuacoes if p.aluno_id}
    alunos = {a.id: a for a in db.query(Aluno).filter(Aluno.id.in_(ids)).all()} if ids else {}
    grupos: dict = {}
    for p in pontuacoes:
        chave = ("id", p.aluno_id) if p.aluno_id else ("nome", chave_nome(p.aluno_nome))
        g = grupos.get(chave)
        if g is None:
            aluno = alunos.get(p.aluno_id)
            g = grupos[chave] = {
                "aluno_id": p.aluno_id,
                "nome": aluno.nome if aluno else limpar_nome(p.aluno_nome),
                "apelido": aluno.apelido if aluno else None,
                "sexo": None,
                "participacoes": 0, "total": 0.0, "melhor": 0.0,
            }
        g["sexo"] = g["sexo"] or p.sexo
        val = _num(p.valor)
        g["participacoes"] += 1
        g["total"] += val
        g["melhor"] = max(g["melhor"], val)
    return sorted(grupos.values(), key=lambda g: g["total"], reverse=True)


def _pontuacoes_do_periodo(db: Session, formato: str, periodo: str):
    return (
        db.query(Pontuacao)
        .join(Desafio, Pontuacao.desafio_id == Desafio.id)
        .join(Treino, Desafio.treino_id == Treino.id)
        .filter(func.strftime(formato, Treino.data) == periodo)
        .filter(Desafio.menor_melhor.isnot(True))   # desafio de tempo não entra na soma de reps
        .all()
    )


@router.get("/ranking/anual", response_model=list[RankingAnualItem])
def get_ranking_anual(db: Session = Depends(get_db)):
    ano = str(hoje_academia().year)
    return [RankingAnualItem(**g) for g in _agrupar(_pontuacoes_do_periodo(db, "%Y", ano), db)]


def _ranking_por_mes(mes: str, db: Session) -> list[RankingMensalItem]:
    return [RankingMensalItem(**g) for g in _agrupar(_pontuacoes_do_periodo(db, "%Y-%m", mes), db)]


@router.get("/ranking/mensal", response_model=list[RankingMensalItem])
def get_ranking_mensal(mes: str = "", db: Session = Depends(get_db)):
    if not mes:
        mes = hoje_academia().strftime("%Y-%m")
    return _ranking_por_mes(mes, db)


@router.get("/ranking/fotos", response_model=dict[int, str])
def get_fotos_ranking(db: Session = Depends(get_db), _=Depends(require_any)):
    """Foto de quem já apareceu em algum ranking ({aluno_id: endereço}). Só para quem entrou no app."""
    com_resultado = db.query(Pontuacao.aluno_id).filter(Pontuacao.aluno_id.isnot(None))
    return dict(
        db.query(Aluno.id, Aluno.foto)
        .filter(Aluno.foto.isnot(None), Aluno.foto != "", Aluno.id.in_(com_resultado))
        .all()
    )


@router.get("/ranking/aluno/{nome}", response_model=list[EvolucaoItem])
def get_evolucao_aluno(nome: str, db: Session = Depends(get_db)):
    aluno = achar_aluno(db, nome)
    return _evolucao(db, aluno.id if aluno else None, chave_nome(nome))


@router.get("/ranking/id/{aluno_id}", response_model=list[EvolucaoItem])
def evolucao_por_id(aluno_id: int, db: Session = Depends(get_db)):
    return _evolucao(db, aluno_por_id(db, aluno_id).id)


def _evolucao(db, aluno_id, chave=None):
    rows = (
        db.query(Pontuacao, Desafio.nome, Treino.data, Desafio.menor_melhor)
        .join(Desafio, Pontuacao.desafio_id == Desafio.id)
        .join(Treino, Desafio.treino_id == Treino.id)
        .filter(Pontuacao.aluno_id == aluno_id)
        .order_by(Treino.data.asc())
        .all()
    )
    return [
        EvolucaoItem(data=str(data), desafio=desafio_nome, valor=p.valor, menor_melhor=bool(menor))
        for p, desafio_nome, data, menor in rows
        if aluno_id is not None or chave_nome(p.aluno_nome) == chave
    ]
