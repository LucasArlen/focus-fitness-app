"""Notificações: envio real (assinatura VAPID + criptografia) contra um serviço de push falso.

Antes desta correção nenhum envio acontecia: a chave em PEM não era aceita pelo
pywebpush e o erro era engolido. E o TTL 0 fazia o serviço de push descartar
notificações para celulares dormindo.
"""
import base64
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import http_ece
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

recebidos = []


class ServicoPushFalso(BaseHTTPRequestHandler):
    def do_POST(self):
        corpo = self.rfile.read(int(self.headers.get("content-length", 0)))
        recebidos.append({"caminho": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "corpo": corpo})
        self.send_response(410 if self.path.endswith("/morto") else 201)   # 410 = celular desinstalou o app
        self.end_headers()

    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def servico():
    srv = HTTPServer(("127.0.0.1", 0), ServicoPushFalso)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


def celular():
    """Par de chaves e segredo como o navegador gera ao se inscrever."""
    chave = ec.generate_private_key(ec.SECP256R1())
    pub = chave.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    auth = os.urandom(16)
    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    return chave, auth, {"p256dh": b64(pub), "auth": b64(auth)}


def test_envio_chega_e_celular_decifra(client, admin, servico):
    recebidos.clear()
    chave, auth, keys = celular()
    vivo, morto = f"{servico}/push/vivo", f"{servico}/push/morto"
    for ep in (vivo, morto):
        assert client.post("/api/push/subscribe", json={"endpoint": ep, "keys": keys}).status_code == 204

    r = client.post("/api/admin/push/teste", headers=admin).json()
    assert r["enviados"] == 1 and r["removidos"] == 1 and r["falhas"] == 0

    msg = next(m for m in recebidos if m["caminho"].endswith("/vivo"))
    assert msg["headers"]["authorization"].startswith("vapid ")          # assinado
    assert int(msg["headers"]["ttl"]) >= 3600                              # não descarta se o celular dormir
    assert msg["headers"]["urgency"] == "high"
    texto = http_ece.decrypt(msg["corpo"], private_key=chave, auth_secret=auth, version="aes128gcm")
    assert json.loads(texto)["title"].endswith("Teste de notificação")

    # inscrição morta (410) foi removida; a viva continua
    assert client.get("/api/admin/push", headers=admin).json()["inscritos"] >= 1
    recebidos.clear()
    client.post("/api/admin/push/teste", headers=admin)
    assert not any(m["caminho"].endswith("/morto") for m in recebidos)
    client.request("DELETE", "/api/push/unsubscribe", json={"endpoint": vivo, "keys": keys})


def test_aviso_dispara_notificacao(client, admin, servico):
    recebidos.clear()
    chave, auth, keys = celular()
    ep = f"{servico}/push/aviso"
    client.post("/api/push/subscribe", json={"endpoint": ep, "keys": keys})
    import datetime
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    a = client.post("/api/avisos", json={"titulo": "Aulão sábado", "categoria": "evento", "expira_em": fim}, headers=admin).json()
    msg = next(m for m in recebidos if m["caminho"].endswith("/aviso"))
    dados = json.loads(http_ece.decrypt(msg["corpo"], private_key=chave, auth_secret=auth, version="aes128gcm"))
    assert dados["body"] == "Aulão sábado"
    client.delete(f"/api/avisos/{a['id']}", headers=admin)
    client.request("DELETE", "/api/push/unsubscribe", json={"endpoint": ep, "keys": keys})


def test_status_e_teste_so_para_admin(client):
    assert client.get("/api/admin/push").status_code == 401
    assert client.post("/api/admin/push/teste").status_code == 401
