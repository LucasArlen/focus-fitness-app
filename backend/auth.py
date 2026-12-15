import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

ALGORITHM = "HS256"


def _get_secret_key() -> str:
    """Lê a chave vigente em cada processo, inclusive após uma rotação."""
    from database import SessionLocal
    from models import AppConfig

    env = os.getenv("SECRET_KEY")
    with SessionLocal() as db:
        row = db.query(AppConfig).filter_by(key="jwt_secret").first()
        # Antes do primeiro lançamento, respeita tokens emitidos com SECRET_KEY.
        if env:
            if row and row.value.startswith("v2."):
                return hmac.digest(env.encode(), row.value.encode(), "sha256").hex()
            return env
        if not row:
            row = AppConfig(key="jwt_secret", value=secrets.token_urlsafe(48))
            db.add(row)
            db.commit()
        return row.value


def trocar_chave_logins(db):
    """Renova o segredo na mesma transação da limpeza, inclusive com SECRET_KEY."""
    from models import AppConfig
    row = db.query(AppConfig).filter_by(key="jwt_secret").first()
    if not row:
        row = AppConfig(key="jwt_secret")
        db.add(row)
    row.value = "v2." + secrets.token_urlsafe(48)


bearer = HTTPBearer(auto_error=False)


def _versao_sessao_admin() -> int:
    from database import SessionLocal
    from admin_auth import versao_sessao
    db = SessionLocal()
    try:
        return versao_sessao(db)
    finally:
        db.close()


def create_token(data: dict, days: int = 7) -> str:
    payload = {**data, "exp": datetime.now(timezone.utc) + timedelta(days=days)}
    return jwt.encode(payload, _get_secret_key(), algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, _get_secret_key(), algorithms=[ALGORITHM])


def require_admin(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Não autorizado")
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("role") != "admin":
            raise HTTPException(401, "Acesso de admin necessário")
        # senha trocada em outro aparelho → logins de admin antigos deixam de valer
        if payload.get("v") != _versao_sessao_admin():
            raise HTTPException(401, "Sessão de admin expirada. Entre de novo.")
        return payload
    except jwt.PyJWTError:
        raise HTTPException(401, "Token inválido")


def require_any(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Não autorizado")
    try:
        return decode_token(credentials.credentials)
    except jwt.PyJWTError:
        raise HTTPException(401, "Token inválido")
