"""Backup do banco SQLite.

- Automático: uma cópia por dia em <pasta do banco>/backups (no Railway,
  /data/backups, no mesmo volume), guardando as últimas MANTER.
- Antes de apagar dados (/admin/reset) e sob demanda (download no admin).

As cópias usam a API de backup do SQLite: ficam consistentes mesmo com o
servidor gravando. Elas protegem contra corrupção, deploy ruim e exclusão
acidental, mas NÃO contra perder o volume inteiro: para isso, baixe uma cópia
pelo admin (Ajustes → Backup) e guarde fora do Railway.

Para restaurar: pare o serviço, substitua /data/quadro.db pela cópia e suba de novo.
"""
import os
import sqlite3
import threading
import time

from database import DB_DIR, DB_PATH
from tempo import agora

PASTA = os.path.join(DB_DIR, "backups")
MANTER = 14
INTERVALO_S = 24 * 3600


def fazer_backup(motivo: str = "auto") -> str:
    os.makedirs(PASTA, exist_ok=True)
    nome = f"quadro-{agora():%Y%m%d-%H%M%S}-{motivo}.db"
    destino = os.path.join(PASTA, nome)
    origem = sqlite3.connect(DB_PATH)
    copia = sqlite3.connect(destino)
    try:
        with copia:
            origem.backup(copia)
    finally:
        copia.close()
        origem.close()
    _rotacionar()
    return destino


def listar() -> list[dict]:
    if not os.path.isdir(PASTA):
        return []
    itens = []
    for nome in os.listdir(PASTA):
        if nome.startswith("quadro-") and nome.endswith(".db"):
            caminho = os.path.join(PASTA, nome)
            itens.append({"nome": nome, "bytes": os.path.getsize(caminho), "criado": os.path.getmtime(caminho)})
    return sorted(itens, key=lambda i: i["criado"], reverse=True)


def _rotacionar():
    for item in listar()[MANTER:]:
        try:
            os.remove(os.path.join(PASTA, item["nome"]))
        except OSError:
            pass


def _precisa_backup() -> bool:
    ultimos = listar()
    return not ultimos or time.time() - ultimos[0]["criado"] >= INTERVALO_S


def _laco():
    while True:
        try:
            if _precisa_backup():
                fazer_backup("auto")
        except Exception as e:      # backup nunca pode derrubar o servidor
            print(f"[backup] falhou: {e}")
        time.sleep(3600)            # confere de hora em hora


def iniciar_agendador():
    threading.Thread(target=_laco, name="backup-diario", daemon=True).start()
