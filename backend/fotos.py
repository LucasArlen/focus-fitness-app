"""Fotos (perfil do aluno e avisos) como arquivos, fora do banco.

Antes, as fotos ficavam dentro do banco em base64 e a lista de avisos mandava
todas de uma vez (pesado no 4G). Agora cada foto é um arquivo em
<pasta do banco>/fotos (no Railway, /data/fotos) e o banco guarda só o
endereço /api/fotos/<nome>. O app continua enviando a foto como data URL;
a conversão acontece aqui.
"""
import base64
import binascii
import os
import re
import uuid

from fastapi import HTTPException
from sqlalchemy import text

from database import DB_DIR

PASTA = os.path.join(DB_DIR, "fotos")
PREFIXO_URL = "/api/fotos/"
MAX_BYTES = 3 * 1024 * 1024
NOME_VALIDO = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")

_ASSINATURAS = {            # bytes iniciais de cada formato aceito
    "jpg": (b"\xff\xd8\xff",),
    "png": (b"\x89PNG\r\n\x1a\n",),
    "webp": (b"RIFF",),
}


def _extensao(dados: bytes):
    for ext, inicios in _ASSINATURAS.items():
        if any(dados.startswith(i) for i in inicios):
            if ext == "webp" and dados[8:12] != b"WEBP":
                continue
            return ext
    return None


def salvar(valor):
    """Recebe o que o app manda (data URL, endereço já salvo ou vazio) e devolve o endereço."""
    if not valor:
        return None
    if valor.startswith(PREFIXO_URL):           # já é uma foto salva: mantém
        return valor if caminho(valor[len(PREFIXO_URL):]) else None
    m = re.match(r"^data:image/[a-z+.-]+;base64,(.+)$", valor, re.S)
    if not m:
        raise HTTPException(400, "Foto inválida")
    try:
        dados = base64.b64decode(m.group(1), validate=False)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "Foto inválida")
    if len(dados) > MAX_BYTES:
        raise HTTPException(400, "Foto grande demais (máximo 3 MB)")
    ext = _extensao(dados)
    if not ext:
        raise HTTPException(400, "Formato de foto não suportado (use JPEG, PNG ou WebP)")
    os.makedirs(PASTA, exist_ok=True)
    nome = f"{uuid.uuid4().hex}.{ext}"
    with open(os.path.join(PASTA, nome), "wb") as f:
        f.write(dados)
    return PREFIXO_URL + nome


def caminho(nome: str):
    """Caminho do arquivo, só para nomes gerados aqui (nada de ../)."""
    if not NOME_VALIDO.match(nome or ""):
        return None
    p = os.path.join(PASTA, nome)
    return p if os.path.isfile(p) else None


def apagar(url):
    if url and url.startswith(PREFIXO_URL):
        p = caminho(url[len(PREFIXO_URL):])
        if p:
            try:
                os.remove(p)
            except OSError:
                pass


def migrar_base64(engine):
    """Converte as fotos antigas guardadas em base64 dentro do banco. Pode rodar sempre."""
    with engine.begin() as conn:
        for tabela in ("alunos", "avisos"):
            linhas = conn.execute(text(f"SELECT id, foto FROM {tabela} WHERE foto LIKE 'data:%'")).fetchall()
            for id_, foto in linhas:
                try:
                    novo = salvar(foto)
                except HTTPException:
                    novo = None                 # foto antiga corrompida: some em vez de quebrar a tela
                conn.execute(text(f"UPDATE {tabela} SET foto = :f WHERE id = :id"), {"f": novo, "id": id_})
