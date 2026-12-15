import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

ALGORITHM = "HS256"
_secret_key = None


def _get_secret_key() -> str:
    """Chave de assinatura dos tokens.

    Usa a variável de ambiente SECRET_KEY se existir; senão gera uma chave
    aleatória no primeiro uso e guarda no banco (volume /data no Railway),
    para sobreviver aos deploys.
    """
    global _secret_key
    if _secret_key:
        return _secret_key

    env_key = os.getenv("SECRET_KEY")
    if env_key:
        _secret_key = env_key
        return _secret_key

    from database import SessionLocal
    from models import AppConfig

    db = SessionLocal()
    try:
        row = db.query(AppConfig).filter(AppConfig.key == "jwt_secret").first()
        if not row:
            row = AppConfig(key="jwt_secret", value=secrets.token_urlsafe(48))
            db.add(row)
            db.commit()
        _secret_key = row.value
    finally:
        db.close()
    return _secret_key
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
