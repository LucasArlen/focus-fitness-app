import json
import os

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import require_admin
from database import get_db
from models import AppConfig, PushSubscription

router = APIRouter()

VAPID_EMAIL = os.getenv("VAPID_EMAIL", "mailto:admin@focusfitness.app")


# ── VAPID key management ─────────────────────────────────────────────────────

def _generate_vapid_keys():
    """Generate ECDH P-256 key pair for VAPID, return (private_pem, public_b64)."""
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.backends import default_backend
    from cryptography.hazmat.primitives import serialization
    import base64

    private_key = ec.generate_private_key(ec.SECP256R1(), default_backend())

    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.TraditionalOpenSSL,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    public_bytes = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )
    public_b64 = base64.urlsafe_b64encode(public_bytes).rstrip(b"=").decode("utf-8")

    return private_pem, public_b64


def get_vapid_keys(db: Session):
    """Return (private_pem, public_b64), generating and persisting if absent."""
    priv_row = db.query(AppConfig).filter(AppConfig.key == "vapid_private").first()
    pub_row  = db.query(AppConfig).filter(AppConfig.key == "vapid_public").first()

    if priv_row and pub_row:
        return priv_row.value, pub_row.value

    private_pem, public_b64 = _generate_vapid_keys()
    db.add(AppConfig(key="vapid_private", value=private_pem))
    db.add(AppConfig(key="vapid_public",  value=public_b64))
    db.commit()
    return private_pem, public_b64


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/push/vapid-key")
def vapid_key(db: Session = Depends(get_db)):
    _, public_key = get_vapid_keys(db)
    return {"publicKey": public_key}


class SubscriptionIn(BaseModel):
    endpoint: str
    keys: dict  # {"p256dh": "...", "auth": "..."}


@router.post("/push/subscribe", status_code=204)
def subscribe(body: SubscriptionIn, db: Session = Depends(get_db)):
    p256dh = body.keys.get("p256dh", "")
    auth   = body.keys.get("auth", "")

    existing = (
        db.query(PushSubscription)
        .filter(PushSubscription.endpoint == body.endpoint)
        .first()
    )
    if existing:
        existing.p256dh = p256dh
        existing.auth   = auth
    else:
        db.add(PushSubscription(endpoint=body.endpoint, p256dh=p256dh, auth=auth))
    db.commit()


@router.delete("/push/unsubscribe", status_code=204)
def unsubscribe(body: SubscriptionIn, db: Session = Depends(get_db)):
    db.query(PushSubscription).filter(
        PushSubscription.endpoint == body.endpoint
    ).delete()
    db.commit()


# ── Envio ────────────────────────────────────────────────────────────────────

# Guarda a notificação por até 12h se o celular estiver dormindo/sem sinal
# (com TTL 0 o serviço de push descartava tudo que não entregasse na hora).
TTL_S = 12 * 3600


def _vapid(db: Session):
    """Chave de assinatura no formato que o pywebpush entende.

    A chave é guardada em PEM; passada como texto, o pywebpush não conseguia
    lê-la e nenhum envio acontecia. A chave continua a mesma, então os
    celulares já inscritos seguem valendo.
    """
    from py_vapid import Vapid
    private_pem, _ = get_vapid_keys(db)
    return Vapid.from_pem(private_pem.encode())


def send_push_to_all(db: Session, title: str, body: str, tag: str = "notif") -> dict:
    """Envia para todos os inscritos e remove os que não existem mais.

    Nunca derruba a rota que chamou; erros vão para o log do servidor.
    Devolve {"inscritos", "enviados", "falhas", "removidos"}.
    """
    resultado = {"inscritos": 0, "enviados": 0, "falhas": 0, "removidos": 0}
    try:
        from pywebpush import webpush, WebPushException
        vapid = _vapid(db)
    except Exception as e:
        print(f"[push] não foi possível preparar o envio: {e}")
        return resultado

    subs = db.query(PushSubscription).all()
    resultado["inscritos"] = len(subs)
    mortos = []
    for sub in subs:
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps({"title": title, "body": body, "tag": tag}),
                vapid_private_key=vapid,
                vapid_claims={"sub": VAPID_EMAIL},
                ttl=TTL_S,
                headers={"Urgency": "high"},
                timeout=10,
            )
            resultado["enviados"] += 1
        except WebPushException as ex:
            status = ex.response.status_code if ex.response is not None else None
            if status in (404, 410):          # inscrição não existe mais (app desinstalado etc.)
                mortos.append(sub.endpoint)
            else:
                resultado["falhas"] += 1
                print(f"[push] falha ({status}) para {sub.endpoint[:60]}...: {ex}")
        except Exception as e:
            resultado["falhas"] += 1
            print(f"[push] erro para {sub.endpoint[:60]}...: {e}")

    for ep in mortos:
        db.query(PushSubscription).filter(PushSubscription.endpoint == ep).delete()
    if mortos:
        db.commit()
    resultado["removidos"] = len(mortos)
    return resultado


@router.get("/admin/push")
def status_push(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: quantos celulares recebem notificações."""
    return {"inscritos": db.query(PushSubscription).count()}


@router.post("/admin/push/teste")
def teste_push(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: manda uma notificação de teste para todos os inscritos."""
    return send_push_to_all(db, "🔔 Teste de notificação", "Se você está vendo isto, as notificações funcionam.", tag="teste")
