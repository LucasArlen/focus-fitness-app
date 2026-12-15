"""Convite da academia: comparação tolerante e códigos sem ambiguidade."""
import pytest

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
    novo = client.post("/api/invite/regenerate", headers=admin).json()["code"]
    assert novo != antigo and len(novo) == 6
    entra = lambda c, n: client.post("/api/aluno/cadastro", json={"nome": n, "invite_code": c}).status_code
    assert entra(novo[:3].lower() + " " + novo[3:].lower(), "Convite Novo") == 200
    assert entra(antigo, "Convite Antigo") == 403
