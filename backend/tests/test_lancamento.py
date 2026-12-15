"""Preparar lançamento: apaga dados de teste, mantém o admin, troca convite e chaves."""
import os
import sqlite3
import zipfile
from contextlib import closing

import pytest

import backup
from conftest import SENHA_ADMIN, ip_unico, login_admin
from database import SessionLocal
from models import AppConfig, ExercicioBanco


def _config(chave):
    db = SessionLocal()
    try:
        row = db.query(AppConfig).filter(AppConfig.key == chave).first()
        return row.value if row else None
    finally:
        db.close()


def preparar(client, admin, senha=SENHA_ADMIN, confirmacao="LIBERAR", **extra):
    return client.post("/api/admin/preparar-lancamento", json={"senha": senha, "confirmacao": confirmacao, **extra},
                       headers={**admin, "X-Forwarded-For": ip_unico()})


def test_exige_senha_e_confirmacao(client, admin):
    assert preparar(client, admin, senha="errada").status_code == 403
    assert preparar(client, admin, confirmacao="sim").status_code == 400
    assert client.post("/api/admin/preparar-lancamento", json={"senha": SENHA_ADMIN, "confirmacao": "LIBERAR"}).status_code == 401


def test_prepara_o_app_para_liberar(client, admin, treino_hoje, novo_aluno):
    _, aluno = novo_aluno("Aluno de Teste")
    foto = client.patch("/api/aluno/perfil", headers=aluno,
                        json={"foto": "data:image/jpeg;base64,/9j/AA=="}).json()["foto"]
    assert client.get(foto).status_code == 200
    convite_antigo = client.get("/api/invite", headers=admin).json()["code"]
    vapid_antiga = client.get("/api/push/vapid-key").json()["publicKey"]
    jwt_antiga = _config("jwt_secret")
    with SessionLocal() as db:
        banco_antes = db.query(ExercicioBanco).count()

    r = preparar(client, admin)
    assert r.status_code == 200, r.text
    dados = r.json()
    assert dados["apagados"]["alunos"] >= 1 and dados["apagados"]["treinos"] >= 1
    assert dados["backup"].endswith("-antes-do-lancamento.db")
    assert any(b["nome"] == dados["backup"] for b in backup.listar())         # dá para voltar atrás

    copia = os.path.join(backup.PASTA, dados["backup"])
    with closing(sqlite3.connect(copia)) as con:
        assert con.execute("SELECT COUNT(*) FROM alunos WHERE foto=?", (foto,)).fetchone()[0] == 1
    with zipfile.ZipFile(copia + ".fotos.zip") as z:
        assert z.read("fotos/" + os.path.basename(foto)) == bytes([255, 216, 255, 0])
    assert client.get(foto).status_code == 404

    # logins antigos (admin e aluno) deixam de valer; o admin entra de novo com a mesma senha
    assert dados["chave_logins_trocada"] is True and _config("jwt_secret") != jwt_antiga
    assert client.get("/api/invite", headers=admin).status_code == 401
    assert client.get("/api/aluno/perfil", headers=aluno).status_code == 401
    novo_admin = {"Authorization": f"Bearer {login_admin(client).json()['access_token']}"}

    # dados de teste apagados; banco de exercícios mantido
    assert client.get("/api/alunos", headers=novo_admin).json()["total"] == 0
    assert client.get("/api/treino/hoje").status_code == 404
    assert client.get("/api/avisos").json() == []
    with SessionLocal() as db:
        assert db.query(ExercicioBanco).count() == banco_antes
    assert client.get("/api/academia/status").json()["ativo"] is False

    # convite e chave de notificação novos
    assert dados["convite"] != convite_antigo and len(dados["convite"]) == 6
    assert client.get("/api/invite", headers=novo_admin).json()["code"] == dados["convite"]
    assert client.get("/api/push/vapid-key").json()["publicKey"] != vapid_antiga

    # o app segue funcionando: aluno novo entra com o convite novo
    r = client.post("/api/aluno/cadastro", json={"nome": "Primeiro Aluno", "invite_code": dados["convite"]})
    assert r.status_code == 200
    assert client.post("/api/aluno/cadastro", json={"nome": "Outro", "invite_code": convite_antigo}).status_code == 403


@pytest.mark.parametrize("falha", ["backup.fazer_backup", "backup.copiar_fotos_lancamento",
                                  "routers.aluno.trocar_chave_logins"])
def test_falha_preserva_dados_e_chaves(client, admin, novo_aluno, monkeypatch, falha):
    _, aluno = novo_aluno()
    client.get("/api/push/vapid-key")
    chaves = ["invite_code", "vapid_public", "vapid_private", "jwt_secret"]
    antes = [_config(k) for k in chaves]

    def falhar(*args):
        raise OSError("falha simulada")

    monkeypatch.setattr(falha, falhar)
    with pytest.raises(OSError, match="falha simulada"):
        preparar(client, admin)
    assert [_config(k) for k in chaves] == antes
    assert client.get("/api/aluno/perfil", headers=aluno).status_code == 200
    assert client.get("/api/invite", headers=admin).status_code == 200


def test_lancamento_com_chave_do_servidor(client, monkeypatch, novo_aluno):
    monkeypatch.setenv("SECRET_KEY", "chave-de-teste-com-mais-de-trinta-e-dois-caracteres")
    admin = {"Authorization": f"Bearer {login_admin(client).json()['access_token']}"}
    _, aluno = novo_aluno()
    assert preparar(client, admin).status_code == 200
    assert preparar(client, admin).status_code == 401
    assert client.get("/api/aluno/perfil", headers=aluno).status_code == 401
    novo = {"Authorization": f"Bearer {login_admin(client).json()['access_token']}"}
    assert client.get("/api/invite", headers=novo).status_code == 200
