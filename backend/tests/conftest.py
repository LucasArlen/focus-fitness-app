"""Ambiente de teste isolado.

Antes de importar o app: banco e site falsos numa pasta temporária, backup
automático desligado e nenhuma variável de produção. O banco local
(backend/quadro.db) e o de produção nunca são tocados.

Rodar:  cd backend && python -m pytest
"""
import itertools
import os
import pathlib
import shutil
import sys
import tempfile

import pytest

BACKEND = pathlib.Path(__file__).resolve().parents[1]
TMP = pathlib.Path(tempfile.mkdtemp(prefix="quadro-testes-"))

# site falso (o que o Dockerfile copia de frontend/dist para static/)
SITE = TMP / "site"
(SITE / "assets").mkdir(parents=True)
(SITE / "index.html").write_text("<!doctype html><title>Focus Fitness</title>", encoding="utf-8")
(SITE / "sw.js").write_text("// sw", encoding="utf-8")
(SITE / "manifest.json").write_text("{}", encoding="utf-8")
(SITE / "favicon.svg").write_text("<svg/>", encoding="utf-8")
(SITE / "assets" / "index-abc123.js").write_text("console.log(1)", encoding="utf-8")

os.environ["QUADRO_DB_DIR"] = str(TMP)
os.environ["STATIC_DIR"] = str(SITE)
os.environ["BACKUP_AUTOMATICO"] = "0"
for var in ("SECRET_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD", "APP_TZ"):
    os.environ.pop(var, None)

sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402  (cria o banco temporário e prepara o admin)

SENHA_ADMIN = "quadro123"   # banco novo sem senha definida → senha padrão antiga
_seq = itertools.count(1)


def pytest_sessionfinish(session, exitstatus):
    shutil.rmtree(TMP, ignore_errors=True)


@pytest.fixture(scope="session")
def client():
    return TestClient(main.app)


@pytest.fixture(scope="session")
def tmp_dir():
    return TMP


def ip_unico() -> str:
    """IP diferente por chamada: o limite de tentativas é por IP."""
    n = next(_seq)
    return f"10.{n // 65536 % 256}.{n // 256 % 256}.{n % 256}"


def login_admin(client, senha=SENHA_ADMIN, usuario="admin"):
    return client.post("/api/admin/login", json={"username": usuario, "password": senha},
                       headers={"X-Forwarded-For": ip_unico()})


@pytest.fixture
def admin(client):
    """Headers de admin logado."""
    r = login_admin(client)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def convite(client, admin):
    return client.get("/api/invite", headers=admin).json()["code"]


@pytest.fixture
def novo_aluno(client, convite):
    """Cria um aluno com nome único e devolve (nome, headers)."""
    def criar(prefixo="Aluno"):
        nome = f"{prefixo} {next(_seq)}"
        r = client.post("/api/aluno/cadastro", json={"nome": nome, "invite_code": convite})
        assert r.status_code == 200, r.text
        return nome, {"Authorization": f"Bearer {r.json()['access_token']}"}
    return criar


@pytest.fixture
def treino_hoje(client, admin):
    """Publica o treino de hoje (no fuso da academia) com desafio e devolve o JSON."""
    import tempo
    corpo = {
        "data": tempo.hoje().isoformat(),
        "desafio_nome": "Max burpees",
        "blocos": [
            {"nome": "Aquecimento", "linhas": [
                {"exercicio": "Polichinelo", "serie": "3x 30s"},
                {"exercicio": "Mobilidade", "serie": "2x 10"}]},
            {"nome": "Força", "linhas": [
                {"exercicio": "Agachamento", "serie": "4x 8"}]},
        ],
    }
    r = client.post("/api/treino", json=corpo, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()
