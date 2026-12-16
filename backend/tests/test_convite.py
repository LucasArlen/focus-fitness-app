"""Convite da academia: comparação tolerante e códigos sem ambiguidade."""
import pytest

from conftest import SENHA_ADMIN, ip_unico
from convite import confere, gerar_codigo


@pytest.mark.parametrize("digitado, valido, esperado", [
    ("BbOx81tX", "BbOx81tX", True),    # exato
    ("bb0x8ltx", "BbOx81tX", True),    # O→0, 1→l, minúsculo
    ("BBOX8ITX", "BbOx81tX", True),    # 1 digitado como I
    ("ABC 234",  "ABC234",   True),    # espaço
    ("Ab-3_x9Q", "ab3x9q",   True),    # hífen e sublinhado ignorados
    ("BbOx81tY", "BbOx81tX", False),   # um caractere diferente
    ("",         "BbOx81tX", False),
])
def test_comparacao(digitado, valido, esperado):
    assert confere(digitado, valido) is esperado


def test_codigos_novos_sem_ambiguidade():
    for _ in range(300):
        c = gerar_codigo()
        assert len(c) == 6
        assert not set(c) & set("O0I1L")


def test_gerar_novo_invalida_o_anterior(client, admin):
    antigo = client.get("/api/invite", headers=admin).json()["code"]
    novo = client.post("/api/invite/regenerate", headers=admin, json={"senha": SENHA_ADMIN}).json()["code"]
    assert novo != antigo and len(novo) == 6
    entra = lambda c, n: client.post("/api/aluno/cadastro", json={"nome": n, "invite_code": c}).status_code
    assert entra(novo[:3].lower() + " " + novo[3:].lower(), "Convite Novo") == 200
    assert entra(antigo, "Convite Antigo") == 403


def test_troca_exige_admin_e_senha_sem_invalidar_convite(client, admin, novo_aluno):
    _, aluno = novo_aluno()
    url = "/api/invite/regenerate"
    antes = client.get("/api/invite", headers=admin).json()
    for headers in ({}, aluno):
        assert client.post(url, headers=headers, json={"senha": SENHA_ADMIN}).status_code == 401
    assert client.post(url, headers=admin).status_code == 422
    headers = {**admin, "X-Forwarded-For": ip_unico()}
    assert client.post(url, headers=headers, json={"senha": "errada"}).status_code == 403
    assert client.get("/api/invite", headers=admin).json() == antes


def test_troca_respeita_bloqueio_do_admin(client, admin, monkeypatch):
    import admin_auth
    ip = ip_unico()
    monkeypatch.setattr(admin_auth, "bloqueado_por", lambda origem: 60 if origem == ip else 0)
    antes = client.get("/api/invite", headers=admin).json()
    r = client.post("/api/invite/regenerate", headers={**admin, "X-Forwarded-For": ip},
                    json={"senha": SENHA_ADMIN})
    assert r.status_code == 429
    assert client.get("/api/invite", headers=admin).json() == antes
