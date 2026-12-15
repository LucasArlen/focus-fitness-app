"""Nome do aluno: forma de exibir e chave de comparação.

A chave ignora maiúsculas, acentos e espaços extras, para que "Ana Silva",
"ana silva" e "Ána  Silva" sejam a mesma pessoa (no cadastro, no ranking,
na chamada e nas pontuações).
"""
import re
import unicodedata

from fastapi import HTTPException
from sqlalchemy.orm import Session


def limpar_nome(nome: str) -> str:
    """Nome para exibir: sem espaços sobrando."""
    return re.sub(r"\s+", " ", nome or "").strip()


def chave_nome(nome: str) -> str:
    """Chave de comparação: sem acento, sem maiúscula, espaços normalizados."""
    s = unicodedata.normalize("NFKD", limpar_nome(nome))
    s = "".join(c for c in s if not unicodedata.combining(c))
    return s.casefold()


def achar_aluno(db: Session, nome: str):
    """Aluno cadastrado com esse nome (pela chave), ou None."""
    from models import Aluno
    chave = chave_nome(nome)
    if not chave:
        return None
    aluno = db.query(Aluno).filter(Aluno.nome_chave == chave).first()
    if aluno:
        return aluno
    # Apenas nomes ambíguos da migração ficam sem chave.
    candidatos = [a for a in db.query(Aluno).filter(Aluno.nome_chave.is_(None))
                  if chave_nome(a.nome) == chave]
    for a in candidatos:
        if a.nome == nome:
            return a
    if candidatos:
        raise HTTPException(400, "Há cadastros parecidos. Use o nome exatamente como cadastrado.")
    return None


def aluno_por_id(db: Session, aluno_id: int):
    from models import Aluno
    aluno = db.get(Aluno, aluno_id)
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    return aluno
