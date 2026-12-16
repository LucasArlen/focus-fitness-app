"""Credenciais do admin.

- A senha fica só como hash PBKDF2-SHA256 (com sal), nunca em texto puro.
  Na subida do servidor, a senha antiga em texto puro é convertida e apagada.
- Banco novo sem credenciais: usa ADMIN_USERNAME/ADMIN_PASSWORD do ambiente;
  sem elas, a senha padrão antiga (marcada como padrão, o app avisa para trocar).
- Limite de tentativas de login por IP.
- "Versão da sessão": trocar a senha derruba os logins de admin em outros aparelhos.
"""
import hashlib
import hmac
import os
import secrets
import threading
import time

from fastapi import HTTPException, Request
from sqlalchemy.orm import Session

from models import AppConfig

ITERACOES = 260_000
SENHA_MIN = 8

# Só para bancos antigos/novos sem senha definida (o app avisa para trocar)
_USUARIO_PADRAO = "admin"
_SENHA_PADRAO = "quadro123"


# ── hash ──────────────────────────────────────────────────────────────────────

def hash_senha(senha: str) -> str:
    sal = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", senha.encode(), sal, ITERACOES)
    return f"pbkdf2_sha256${ITERACOES}${sal.hex()}${dk.hex()}"


def confere_senha(senha: str, guardado: str) -> bool:
    try:
        _, it, sal, dk = guardado.split("$")
        calc = hashlib.pbkdf2_hmac("sha256", senha.encode(), bytes.fromhex(sal), int(it))
        return hmac.compare_digest(calc.hex(), dk)
    except (ValueError, AttributeError):
        return False


# ── AppConfig ─────────────────────────────────────────────────────────────────

def _get(db, chave):
    row = db.query(AppConfig).filter(AppConfig.key == chave).first()
    return row.value if row else None


def _set(db, chave, valor):
    row = db.query(AppConfig).filter(AppConfig.key == chave).first()
    if row:
        row.value = valor
    else:
        db.add(AppConfig(key=chave, value=valor))


def _del(db, chave):
    db.query(AppConfig).filter(AppConfig.key == chave).delete()


def preparar_credenciais(db):
    """Roda na subida: garante hash, remove texto puro, inicializa a sessão."""
    usuario = _get(db, "admin_username")
    hash_ = _get(db, "admin_password_hash")
    texto_puro = _get(db, "admin_password")

    if not hash_:
        if texto_puro:                                   # senha antiga em texto puro
            senha, padrao = texto_puro, texto_puro == _SENHA_PADRAO
        elif os.getenv("ADMIN_PASSWORD"):                # definida no Railway
            senha, padrao = os.getenv("ADMIN_PASSWORD"), False
            usuario = os.getenv("ADMIN_USERNAME") or usuario
        else:                                            # nada definido: padrão antigo
            senha, padrao = _SENHA_PADRAO, True
        _set(db, "admin_password_hash", hash_senha(senha))
        _set(db, "admin_senha_padrao", "1" if padrao else "0")
    if not _get(db, "admin_username"):
        _set(db, "admin_username", usuario or os.getenv("ADMIN_USERNAME") or _USUARIO_PADRAO)
    if texto_puro is not None:
        _del(db, "admin_password")
    if not _get(db, "admin_sessao"):
        _set(db, "admin_sessao", "1")
    db.commit()


def credenciais(db):
    return _get(db, "admin_username"), _get(db, "admin_password_hash")


def senha_padrao(db) -> bool:
    return _get(db, "admin_senha_padrao") == "1"


def versao_sessao(db) -> int:
    return int(_get(db, "admin_sessao") or 1)


def trocar(db, usuario: str, senha: str) -> int:
    """Troca usuário e senha; devolve a nova versão de sessão."""
    nova = versao_sessao(db) + 1
    _set(db, "admin_username", usuario)
    _set(db, "admin_password_hash", hash_senha(senha))
    _set(db, "admin_senha_padrao", "0")
    _set(db, "admin_sessao", str(nova))
    db.commit()
    return nova


# ── limite de tentativas ──────────────────────────────────────────────────────

MAX_FALHAS = 5
JANELA_S = 15 * 60
_falhas: dict[str, list[float]] = {}
_lock = threading.Lock()


def ip_do_request(request) -> str:
    # Atrás do proxy do Railway o IP real vem no X-Forwarded-For
    xff = request.headers.get("x-forwarded-for", "")
    return xff.split(",")[0].strip() or (request.client.host if request.client else "?")


def bloqueado_por(ip: str) -> int:
    """Segundos que faltam de bloqueio (0 = liberado)."""
    agora = time.time()
    with _lock:
        recentes = [t for t in _falhas.get(ip, []) if agora - t < JANELA_S]
        _falhas[ip] = recentes
        if len(recentes) >= MAX_FALHAS:
            return int(JANELA_S - (agora - recentes[0])) + 1
    return 0


def registrar_falha(ip: str):
    with _lock:
        _falhas.setdefault(ip, []).append(time.time())


def limpar_falhas(ip: str):
    with _lock:
        _falhas.pop(ip, None)


def exigir_senha(db: Session, request: Request, senha: str):
    """Ação sensível: pede a senha do admin de novo (com o mesmo bloqueio de tentativas do login)."""
    ip = ip_do_request(request)
    espera = bloqueado_por(ip)
    if espera:
        raise HTTPException(429, f"Muitas tentativas erradas. Tente de novo em {-(-espera // 60)} min.")
    _u, hash_ = credenciais(db)
    if not confere_senha(senha, hash_ or ""):
        registrar_falha(ip)
        raise HTTPException(403, "Senha incorreta")
    limpar_falhas(ip)
