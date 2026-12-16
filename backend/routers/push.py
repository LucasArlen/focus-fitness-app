import json
import os
from concurrent.futures import ThreadPoolExecutor, wait

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from fastapi.security import HTTPAuthorizationCredentials

from auth import bearer, decode_token, require_admin
from database import SessionLocal, get_db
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

    novas = trocar_chaves_push(db)
    db.commit()
    return novas


def trocar_chaves_push(db: Session):
    privada, publica = _generate_vapid_keys()
    for chave, valor in (("vapid_private", privada), ("vapid_public", publica)):
        row = db.query(AppConfig).filter_by(key=chave).first()
        if row:
            row.value = valor
        else:
            db.add(AppConfig(key=chave, value=valor))
    return privada, publica


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/push/vapid-key")
def vapid_key(db: Session = Depends(get_db)):
    _, public_key = get_vapid_keys(db)
    return {"publicKey": public_key}


class SubscriptionIn(BaseModel):
    endpoint: str
    keys: dict  # {"p256dh": "...", "auth": "..."}


def _aluno_logado(credenciais: HTTPAuthorizationCredentials | None):
    """Id do aluno do token, se vier um token de aluno válido (inscrição continua aberta sem login)."""
    if not credenciais:
        return None
    try:
        dados = decode_token(credenciais.credentials)
    except Exception:
        return None
    return int(dados["sub"]) if dados.get("role") == "aluno" else None


@router.post("/push/subscribe", status_code=204)
def subscribe(body: SubscriptionIn, db: Session = Depends(get_db),
              credenciais: HTTPAuthorizationCredentials | None = Depends(bearer)):
    p256dh = body.keys.get("p256dh", "")
    auth   = body.keys.get("auth", "")
    aluno_id = _aluno_logado(credenciais)

    existing = (
        db.query(PushSubscription)
        .filter(PushSubscription.endpoint == body.endpoint)
        .first()
    )
    if existing:
        existing.p256dh = p256dh
        existing.auth   = auth
        existing.aluno_id = aluno_id      # o celular pode ter trocado de conta
    else:
        db.add(PushSubscription(endpoint=body.endpoint, p256dh=p256dh, auth=auth, aluno_id=aluno_id))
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


# Os envios saem em segundo plano: quem publica não espera cada celular responder.
_envios = ThreadPoolExecutor(max_workers=8, thread_name_prefix="push")
_pendentes = set()


def esperar_envios(timeout: float | None = None):
    """Espera o que já foi disparado terminar (desligamento do servidor e testes)."""
    wait(list(_pendentes), timeout=timeout)


def _enviar_um(endpoint: str, chaves: dict, dados: str, vapid) -> str:
    """Manda para um celular, fora da requisição. Devolve "enviados", "falhas" ou "removidos"."""
    from pywebpush import webpush, WebPushException
    try:
        webpush(
            subscription_info={"endpoint": endpoint, "keys": chaves},
            data=dados,
            vapid_private_key=vapid,
            vapid_claims={"sub": VAPID_EMAIL},
            ttl=TTL_S,
            headers={"Urgency": "high"},
            timeout=10,
        )
        return "enviados"
    except WebPushException as ex:
        status = ex.response.status_code if ex.response is not None else None
        if status not in (404, 410):
            print(f"[push] falha ({status}) para {endpoint[:60]}...: {ex}")
            return "falhas"
    except Exception as e:
        print(f"[push] erro para {endpoint[:60]}...: {e}")
        return "falhas"

    # 404/410: a inscrição não existe mais (app desinstalado etc.)
    try:
        with SessionLocal() as db:             # a sessão da requisição já pode ter fechado
            db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint).delete()
            db.commit()
        return "removidos"
    except Exception as e:
        print(f"[push] não removeu inscrição antiga: {e}")   # tenta de novo no próximo envio
        return "falhas"


def send_push_to_all(db: Session, title: str, body: str, tag: str = "notif") -> dict:
    """Envia para todos os inscritos e espera o resultado."""
    return enviar(db, title, body, tag=tag, aguardar=True)


def enviar(db: Session, titulo: str, corpo: str, *, tag: str = "notif", url: str = "/",
           imagem: str | None = None, acoes: list | None = None,
           para: set | None = None, exceto: set | None = None, aguardar: bool = False) -> dict:
    """Dispara uma notificação em segundo plano e remove inscrições que não existem mais.

    url: tela que abre ao tocar.  imagem: foto grande (Android).
    acoes: botões [{"action", "title"}] (Android).
    para: só estes alunos (ids).  exceto: todos menos estes alunos.
    Nunca derruba a rota que chamou; erros vão para o log do servidor.
    aguardar: espera terminar. Sem isso, só "inscritos" vem preenchido no resultado.
    Devolve {"inscritos", "enviados", "falhas", "removidos"}.
    """
    resultado = {"inscritos": 0, "enviados": 0, "falhas": 0, "removidos": 0}
    try:
        vapid = _vapid(db)
    except Exception as e:
        print(f"[push] não foi possível preparar o envio: {e}")
        return resultado

    consulta = db.query(PushSubscription)
    if para is not None:
        consulta = consulta.filter(PushSubscription.aluno_id.in_(para or {-1}))
    if exceto:
        consulta = consulta.filter((PushSubscription.aluno_id.is_(None)) | (PushSubscription.aluno_id.notin_(exceto)))
    subs = consulta.all()
    resultado["inscritos"] = len(subs)
    payload = {"title": titulo, "body": corpo, "tag": tag, "url": url}
    if imagem:
        payload["image"] = imagem
    if acoes:
        payload["actions"] = acoes
    dados = json.dumps(payload)
    futuros = []
    for sub in subs:
        f = _envios.submit(_enviar_um, sub.endpoint, {"p256dh": sub.p256dh, "auth": sub.auth}, dados, vapid)
        _pendentes.add(f)
        f.add_done_callback(_pendentes.discard)
        futuros.append(f)
    if aguardar:
        for f in futuros:
            resultado[f.result()] += 1
    return resultado


@router.get("/admin/push")
def status_push(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: quantos celulares recebem notificações."""
    return {"inscritos": db.query(PushSubscription).count()}


@router.post("/admin/push/teste")
def teste_push(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: manda uma notificação de teste para todos os inscritos."""
    return send_push_to_all(db, "🔔 Teste de notificação", "Se você está vendo isto, as notificações funcionam.", tag="teste")
