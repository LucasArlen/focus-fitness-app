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

from routers.push import esperar_envios

recebidos = []
liberar = threading.Event()          # segura o celular "/lento" até o teste soltar


def chegaram():
    """O envio é em segundo plano: espera terminar antes de olhar o que chegou."""
    esperar_envios(timeout=15)
    return recebidos


def limpar():
    chegaram().clear()


class ServicoPushFalso(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path.endswith("/lento"):
            liberar.wait(10)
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
    limpar()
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
    limpar()
    client.post("/api/admin/push/teste", headers=admin)
    assert not any(m["caminho"].endswith("/morto") for m in recebidos)
    client.request("DELETE", "/api/push/unsubscribe", json={"endpoint": vivo, "keys": keys})


class Celular:
    """Celular inscrito (com ou sem login de aluno) que decifra o que recebe."""
    def __init__(self, client, servico, nome, headers=None):
        self.client, self.ep = client, f"{servico}/push/{nome}"
        self.chave, self.auth, self.keys = celular()
        assert client.post("/api/push/subscribe", json={"endpoint": self.ep, "keys": self.keys},
                           headers=headers or {}).status_code == 204

    def sair(self):
        self.client.request("DELETE", "/api/push/unsubscribe", json={"endpoint": self.ep, "keys": self.keys})


def _msgs(cel):
    caminho = "/" + cel.ep.split("/", 3)[3]
    return [json.loads(http_ece.decrypt(m["corpo"], private_key=cel.chave, auth_secret=cel.auth, version="aes128gcm"))
            for m in chegaram() if m["caminho"] == caminho]


def test_textos_de_aviso_evento_e_feriado(client, admin, servico):
    import datetime
    limpar()
    cel = Celular(client, servico, "avisos")
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    criados = [
        client.post("/api/avisos", json={"titulo": "Aulão de sábado", "categoria": "evento", "data_evento": "Sábado às 9h",
                                         "expira_em": fim}, headers=admin).json(),
        client.post("/api/avisos", json={"titulo": "Nova máquina de remo", "categoria": "aviso", "corpo": "Chegou hoje, já pode usar.",
                                         "expira_em": fim}, headers=admin).json(),
        client.post("/api/avisos", json={"titulo": "Carnaval", "categoria": "feriado", "expira_em": fim}, headers=admin).json(),
    ]
    # saem em paralelo: a ordem de chegada pode variar
    evento, aviso, feriado = sorted(_msgs(cel), key=lambda m: ["Aul", "Avi", "Fer"].index(m["title"][:3]))
    assert evento["title"] == "Aulão de sábado" and evento["body"] == "Sábado às 9h · Toque para confirmar presença"
    assert aviso["title"] == "Aviso: Nova máquina de remo" and aviso["body"] == "Chegou hoje, já pode usar."
    assert feriado["title"] == "Feriado: Carnaval" and feriado["body"] == "Toque para ver os detalhes."
    assert all(m["url"] == "/?tela=avisos" for m in (evento, aviso, feriado))       # abre a tela de avisos
    assert not any("!" in m["title"] for m in (evento, aviso, feriado))             # títulos sem exclamação
    for a in criados:
        client.delete(f"/api/avisos/{a['id']}", headers=admin)
    cel.sair()


def test_aviso_com_foto_vai_com_imagem(client, admin, servico):
    import base64, datetime
    from tests.test_fotos import DATA_URL
    limpar()
    cel = Celular(client, servico, "foto")
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    a = client.post("/api/avisos", json={"titulo": "Com foto", "categoria": "aviso", "expira_em": fim, "foto": DATA_URL},
                    headers=admin).json()
    (msg,) = _msgs(cel)
    assert msg["image"] == a["foto"] and msg["image"].startswith("/api/fotos/")
    client.delete(f"/api/avisos/{a['id']}", headers=admin)
    cel.sair()


def test_treino_publicado_diz_o_que_tem(client, admin, servico):
    import tempo
    limpar()
    cel = Celular(client, servico, "treino")
    import datetime
    data = (tempo.hoje() + datetime.timedelta(days=30)).isoformat()      # dia ainda sem treino → "novo"
    # treino de outro dia não notifica (só o de hoje, na primeira publicação)
    client.post("/api/treino", json={"data": data, "desafio_nome": "", "blocos": [{"nome": "Força", "linhas": [{"exercicio": "Supino", "serie": "3x 10"}]}]},
                headers=admin)
    assert _msgs(cel) == []
    from routers.push import enviar  # noqa: F401
    import notificacoes
    from models import Bloco as S, Desafio, Treino
    treino = Treino(data=tempo.hoje(), desafio=Desafio(nome="Max burpees"),
               blocos=[S(nome="Aquecimento", sugestao=False), S(nome="Força", sugestao=False),
                       S(nome="Metcon", sugestao=False), S(nome="Alongamento", sugestao=True)])
    from database import SessionLocal
    db = SessionLocal()
    try:
        notificacoes.treino_publicado(db, treino)
    finally:
        db.close()
    (msg,) = _msgs(cel)
    assert msg["title"] == "Treino de hoje"
    assert msg["body"] == "Aquecimento, Força e Metcon · Desafio: Max burpees"   # sugestão opcional fica de fora
    assert msg["url"] == "/?tela=treino"
    cel.sair()


def test_treino_publicado_na_vespera(client, admin, servico, monkeypatch):
    import datetime
    import notificacoes
    import routers.treino
    hoje = datetime.date(2031, 3, 5)                  # quarta-feira, longe dos dias dos outros testes
    monkeypatch.setattr(routers.treino, "hoje_academia", lambda: hoje)
    monkeypatch.setattr(notificacoes, "hoje", lambda: hoje)
    limpar()
    cel = Celular(client, servico, "vespera")
    publicar = lambda dia: client.post("/api/treino", headers=admin, json={
        "data": dia, "desafio_nome": "Max burpees",
        "blocos": [{"nome": "Força", "linhas": [{"exercicio": "Supino", "serie": "3x 10"}]}]})

    assert client.get("/api/treino/amanha").json() is None
    publicar("2031-03-07")                            # depois de amanhã: não avisa
    assert _msgs(cel) == []
    publicar("2031-03-06")
    publicar("2031-03-06")                            # editar não avisa de novo
    [msg] = _msgs(cel)
    assert msg["title"] == "Treino de amanhã, quinta, já disponível"
    assert msg["body"] == "Força · Desafio: Max burpees"
    assert msg["url"] == "/?tela=treino&dia=2031-03-06"
    assert client.get("/api/treino/amanha").json()["data"] == "2031-03-06"
    cel.sair()


def test_pontuacao_nao_notifica_e_ranking_e_pessoal(client, admin, servico, treino_hoje, novo_aluno):
    limpar()
    nome_a, h_a = novo_aluno("Ana Push")
    nome_b, h_b = novo_aluno("Bia Push")
    cel_a = Celular(client, servico, "ana", h_a)          # celulares com login de aluno
    cel_b = Celular(client, servico, "bia", h_b)
    cel_c = Celular(client, servico, "visitante")         # sem login: recebe o pódio
    d = client.get("/api/desafio/hoje").json()
    for p in d["pontuacoes"]:                            # começa limpo (outros testes usam o mesmo desafio)
        client.delete(f"/api/pontuacao/{p['id']}", headers=admin)
    for nome, valor in ((nome_a, "71"), (nome_b, "66"), (nome_a, "72")):
        client.post(f"/api/desafio/{d['id']}/pontuacao", json={"aluno_nome": nome, "valor": valor}, headers=admin)
    assert chegaram() == []                                # lançar/corrigir pontuação não notifica ninguém

    client.put(f"/api/desafio/{d['id']}/fechar", headers=admin)
    (a,), (b,), (c,) = _msgs(cel_a), _msgs(cel_b), _msgs(cel_c)
    assert a["title"].endswith("você venceu!") and "72" in a["body"]
    assert b["title"].endswith("você ficou em 2º") and "66" in b["body"]
    assert c["title"].startswith("Ranking:") and c["body"].startswith("1º Ana (72)")
    assert all(m["url"] == "/?tela=desafio" for m in (a, b, c))
    for cel in (cel_a, cel_b, cel_c):
        cel.sair()


def test_inscricao_fica_ligada_ao_aluno(client, servico, novo_aluno):
    from database import SessionLocal
    from models import PushSubscription
    _, h = novo_aluno("Dono Celular")
    cel = Celular(client, servico, "dono", h)
    db = SessionLocal()
    try:
        sub = db.query(PushSubscription).filter(PushSubscription.endpoint == cel.ep).one()
        assert sub.aluno_id is not None
    finally:
        db.close()
    cel.sair()


def test_status_e_teste_so_para_admin(client):
    assert client.get("/api/admin/push").status_code == 401
    assert client.post("/api/admin/push/teste").status_code == 401


def test_notificacoes_por_categoria(client, admin, servico, treino_hoje, novo_aluno):
    """Treino e resultado do desafio chegam com os blocos, a carga e o pódio da categoria."""
    import notificacoes
    import tempo
    from database import SessionLocal
    from models import Bloco, Desafio, Treino
    pessoas = {}
    for nome, sexo in (("Homem A", "M"), ("Homem B", "M"), ("Mulher A", "F")):
        n, h = novo_aluno(nome)
        aluno_id = client.post("/api/aluno/renovar", headers=h).json()["aluno_id"]
        assert client.put(f"/api/admin/alunos/id/{aluno_id}/sexo", json={"sexo": sexo}, headers=admin).status_code == 200
        pessoas[nome] = (n, Celular(client, servico, nome.replace(" ", ""), h))
    visitante = Celular(client, servico, "semlogin")
    limpar()

    db = SessionLocal()
    try:
        notificacoes.treino_publicado(db, Treino(
            data=tempo.hoje(), desafio=Desafio(nome="Supino", carga_m="40 kg", carga_f="25 kg"),
            blocos=[Bloco(nome="Aquecimento"), Bloco(nome="Peito", publico="M"), Bloco(nome="Glúteo", publico="F")]))
    finally:
        db.close()
    (m,), (f,), (v,) = (_msgs(c) for c in (pessoas["Homem A"][1], pessoas["Mulher A"][1], visitante))
    assert m["body"] == "Aquecimento e Peito · Desafio: Supino (40 kg)"
    assert f["body"] == "Aquecimento e Glúteo · Desafio: Supino (25 kg)"
    assert v["body"] == "Treinos diferentes para homens e mulheres · Desafio: Supino"

    d = client.get("/api/desafio/hoje").json()
    for p in d["pontuacoes"]:
        client.delete(f"/api/pontuacao/{p['id']}", headers=admin)
    for nome, valor in (("Homem A", "50"), ("Homem B", "40"), ("Mulher A", "30")):
        client.post(f"/api/desafio/{d['id']}/pontuacao", json={"aluno_nome": pessoas[nome][0], "valor": valor}, headers=admin)
    limpar()
    client.put(f"/api/desafio/{d['id']}/fechar", headers=admin)
    (a,), (b,), (f,), (v,) = (_msgs(c) for c in (*(pessoas[n][1] for n in ("Homem A", "Homem B", "Mulher A")), visitante))
    assert a["title"].endswith("você venceu no masculino!") and "2 participantes" in a["body"]
    assert b["title"].endswith("você ficou em 2º no masculino")
    assert f["title"].endswith("você venceu no feminino!") and "1 participante." in f["body"]
    assert v["body"] == "Masculino: 1º Homem (50) · 2º Homem (40)\nFeminino: 1º Mulher (30)"
    for _n, cel in pessoas.values():
        cel.sair()
    visitante.sair()


def test_publicar_nao_espera_os_celulares(client, admin, servico):
    import datetime
    limpar()
    liberar.clear()
    cel = Celular(client, servico, "lento")
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    try:
        r = client.post("/api/avisos", json={"titulo": "Rápido", "categoria": "aviso", "expira_em": fim}, headers=admin)
        assert r.status_code == 200
        assert recebidos == []                           # respondeu com o envio ainda preso
    finally:
        liberar.set()
    (msg,) = _msgs(cel)                                  # e a notificação chega depois
    assert msg["title"] == "Aviso: Rápido"
    client.delete(f"/api/avisos/{r.json()['id']}", headers=admin)
    cel.sair()


def test_inscricao_morta_sai_tambem_em_segundo_plano(client, admin, servico):
    import datetime
    from database import SessionLocal
    from models import PushSubscription
    cel = Celular(client, servico, "outro/morto")
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    a = client.post("/api/avisos", json={"titulo": "Limpeza", "categoria": "aviso", "expira_em": fim}, headers=admin).json()
    chegaram()
    with SessionLocal() as db:
        assert not db.query(PushSubscription).filter(PushSubscription.endpoint == cel.ep).count()
    client.delete(f"/api/avisos/{a['id']}", headers=admin)
