"""Login do admin: hash, migração da senha antiga, bloqueio e troca de senha."""
import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import admin_auth
from conftest import SENHA_ADMIN, ip_unico, login_admin
from database import Base
from models import AppConfig


def banco_vazio(**config):
    eng = create_engine("sqlite://")
    Base.metadata.create_all(eng)
    db = sessionmaker(bind=eng)()
    for k, v in config.items():
        db.add(AppConfig(key=k, value=v))
    db.commit()
    return db


def tem(db, chave):
    return db.query(AppConfig).filter(AppConfig.key == chave).first() is not None


# ── migração (unidade) ────────────────────────────────────────────────────────

def test_senha_em_texto_puro_vira_hash():
    db = banco_vazio(admin_username="lucas", admin_password="SenhaForte99")
    admin_auth.preparar_credenciais(db)
    usuario, hash_ = admin_auth.credenciais(db)
    assert usuario == "lucas"
    assert admin_auth.confere_senha("SenhaForte99", hash_)
    assert "SenhaForte99" not in hash_
    assert not tem(db, "admin_password")
    assert not admin_auth.senha_padrao(db)
    admin_auth.preparar_credenciais(db)           # rodar de novo não estraga
    assert admin_auth.confere_senha("SenhaForte99", admin_auth.credenciais(db)[1])


def test_banco_sem_senha_usa_padrao_marcada():
    db = banco_vazio()
    admin_auth.preparar_credenciais(db)
    assert admin_auth.confere_senha("quadro123", admin_auth.credenciais(db)[1])
    assert admin_auth.senha_padrao(db)


def test_banco_novo_com_variaveis_de_ambiente(monkeypatch):
    monkeypatch.setenv("ADMIN_USERNAME", "dono")
    monkeypatch.setenv("ADMIN_PASSWORD", "Academia2027!")
    db = banco_vazio()
    admin_auth.preparar_credenciais(db)
    usuario, hash_ = admin_auth.credenciais(db)
    assert usuario == "dono" and admin_auth.confere_senha("Academia2027!", hash_)
    assert not admin_auth.senha_padrao(db)


# ── API ───────────────────────────────────────────────────────────────────────

def test_banco_nao_guarda_senha_em_texto_puro(client):
    from database import SessionLocal
    db = SessionLocal()
    try:
        assert not tem(db, "admin_password")
        assert admin_auth.credenciais(db)[1].startswith("pbkdf2_sha256$")
    finally:
        db.close()


def test_bloqueio_apos_5_erros(client):
    ip = ip_unico()
    tentar = lambda senha: client.post("/api/admin/login", json={"username": "admin", "password": senha},
                                       headers={"X-Forwarded-For": ip}).status_code
    assert [tentar(f"errada{i}") for i in range(5)] == [401] * 5
    assert tentar(SENHA_ADMIN) == 429                        # bloqueado mesmo com a senha certa
    assert login_admin(client).status_code == 200            # outro IP continua entrando


def test_troca_de_senha(client, admin):
    outro_celular = {"Authorization": f"Bearer {login_admin(client).json()['access_token']}"}
    trocar = lambda atual, nova, h=admin: client.put(
        "/api/admin/credenciais", json={"senha_atual": atual, "username": "admin", "password": nova}, headers=h)

    assert trocar("errada", "NovaSenha123").status_code == 403
    assert trocar(SENHA_ADMIN, "curta").status_code == 400
    r = trocar(SENHA_ADMIN, "NovaSenha123")
    assert r.status_code == 200
    novo = {"Authorization": f"Bearer {r.json()['access_token']}"}
    try:
        assert client.get("/api/admin/seguranca", headers=novo).status_code == 200     # este aparelho segue
        assert client.get("/api/admin/seguranca", headers=novo).json()["senha_padrao"] is False
        assert client.get("/api/admin/seguranca", headers=admin).status_code == 401     # login antigo
        assert client.get("/api/invite", headers=outro_celular).status_code == 401      # outro aparelho sai
        assert login_admin(client, SENHA_ADMIN).status_code == 401
        assert login_admin(client, "NovaSenha123").status_code == 200
    finally:
        assert trocar("NovaSenha123", SENHA_ADMIN, novo).status_code == 200            # volta para os outros testes


def test_token_sem_versao_de_sessao_nao_vale(client):
    from auth import create_token
    antigo = create_token({"sub": "admin", "role": "admin"})      # formato anterior, sem "v"
    assert client.get("/api/invite", headers={"Authorization": f"Bearer {antigo}"}).status_code == 401
