"""Entrega do site: nada fora de static/ (banco, código) e cabeçalhos de cache."""
import pytest

ATAQUES = [
    "/../quadro.db", "/..%2Fquadro.db", "/%2e%2e/quadro.db", "/..%5Cquadro.db",
    "/../../quadro.db", "/../main.py", "/assets/../../quadro.db", "/assets/..%2F..%2Fquadro.db",
]


@pytest.mark.parametrize("caminho", ATAQUES)
def test_nao_entrega_arquivo_fora_do_site(client, caminho):
    r = client.get(caminho)
    assert not r.content.startswith(b"SQLite format 3")
    assert b"import " not in r.content[:200]


def test_cache_para_apps_instalados(client):
    for caminho in ("/", "/treino", "/sw.js", "/manifest.json"):
        assert client.get(caminho).headers.get("cache-control") == "no-cache", caminho
    assert "immutable" in client.get("/assets/index-abc123.js").headers["cache-control"]
    assert client.get("/favicon.svg").headers["cache-control"] == "public, max-age=86400"
    assert client.get("/assets/nao-existe.js").status_code == 404


def test_api_continua_respondendo(client):
    assert client.get("/api/academia/status").status_code == 200
    assert b"Focus Fitness" in client.get("/qualquer/rota/do/app").content
