"""Fotos como arquivos: envio, validação, troca/remoção, migração e backup."""
import base64
import datetime
import io
import os
import zipfile

from sqlalchemy import text

import fotos
from database import engine

# JPEG mínimo de verdade (1x1)
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////"
    "2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QA"
    "FAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwD"
    "AQACEQMRAD8AP//Z"
)
DATA_URL = "data:image/jpeg;base64," + base64.b64encode(JPEG).decode()


def arquivo(url):
    return fotos.caminho(url[len(fotos.PREFIXO_URL):])


def test_foto_de_perfil_vira_arquivo(client, novo_aluno):
    _, aluno = novo_aluno()
    r = client.patch("/api/aluno/perfil", json={"foto": DATA_URL}, headers=aluno).json()
    url = r["foto"]
    assert url.startswith("/api/fotos/") and url.endswith(".jpg")
    assert client.get("/api/aluno/perfil", headers=aluno).json()["foto"] == url   # banco guarda só o endereço
    f = client.get(url)
    assert f.status_code == 200 and f.content == JPEG
    assert "immutable" in f.headers["cache-control"]

    # trocar a foto apaga o arquivo antigo; reenviar o mesmo endereço não duplica
    assert client.patch("/api/aluno/perfil", json={"foto": url}, headers=aluno).json()["foto"] == url
    nova = client.patch("/api/aluno/perfil", json={"foto": DATA_URL}, headers=aluno).json()["foto"]
    assert nova != url and arquivo(url) is None and arquivo(nova)
    # remover a foto
    assert client.patch("/api/aluno/perfil", json={"foto": ""}, headers=aluno).json()["foto"] is None
    assert arquivo(nova) is None


def test_aviso_com_foto_leve_na_lista(client, admin):
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    a = client.post("/api/avisos", json={"titulo": "Com foto", "categoria": "aviso", "expira_em": fim, "foto": DATA_URL},
                    headers=admin).json()
    assert a["foto"].startswith("/api/fotos/")
    lista = client.get("/api/avisos").text
    assert "base64" not in lista                                  # a lista não carrega mais as imagens
    caminho = arquivo(a["foto"])
    client.delete(f"/api/avisos/{a['id']}", headers=admin)
    assert not os.path.exists(caminho)                             # apagar o aviso apaga a foto


def test_rejeita_o_que_nao_e_imagem(client, novo_aluno):
    _, aluno = novo_aluno()
    falso = "data:image/jpeg;base64," + base64.b64encode(b"<script>alert(1)</script>").decode()
    for ruim in (falso, "nao-e-data-url", "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff" + b"0" * (4 * 1024 * 1024)).decode()):
        assert client.patch("/api/aluno/perfil", json={"foto": ruim}, headers=aluno).status_code == 400


def test_nome_de_arquivo_protegido(client):
    for nome in ("../quadro.db", "..%2Fquadro.db", "..%2F..%2Fquadro.db"):
        assert not client.get(f"/api/fotos/{nome}").content.startswith(b"SQLite format 3")
    for nome in ("x.jpg", "a" * 32 + ".exe", "a" * 32 + ".jpg"):     # fora do padrão ou inexistente
        assert client.get(f"/api/fotos/{nome}").status_code == 404


def test_migra_fotos_antigas_em_base64(client, admin):
    fim = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
    a = client.post("/api/avisos", json={"titulo": "Antigo", "categoria": "aviso", "expira_em": fim}, headers=admin).json()
    with engine.begin() as conn:                                   # simula um registro de antes da mudança
        conn.execute(text("UPDATE avisos SET foto = :f WHERE id = :id"), {"f": DATA_URL, "id": a["id"]})
    fotos.migrar_base64(engine)
    url = next(x for x in client.get("/api/avisos").json() if x["id"] == a["id"])["foto"]
    assert url.startswith("/api/fotos/") and client.get(url).content == JPEG
    fotos.migrar_base64(engine)                                    # rodar de novo não muda nada
    assert next(x for x in client.get("/api/avisos").json() if x["id"] == a["id"])["foto"] == url
    client.delete(f"/api/avisos/{a['id']}", headers=admin)


def test_backup_baixado_leva_as_fotos(client, admin, novo_aluno):
    _, aluno = novo_aluno()
    url = client.patch("/api/aluno/perfil", json={"foto": DATA_URL}, headers=aluno).json()["foto"]
    from conftest import SENHA_ADMIN
    z = zipfile.ZipFile(io.BytesIO(client.post("/api/admin/backup/baixar", json={"senha": SENHA_ADMIN}, headers=admin).content))
    assert f"fotos/{url.rsplit('/', 1)[1]}" in z.namelist()


def test_fotos_do_ranking(client, admin, novo_aluno, treino_hoje):
    nome, aluno = novo_aluno()
    _, outro = novo_aluno()
    url = client.patch("/api/aluno/perfil", json={"foto": DATA_URL}, headers=aluno).json()["foto"]
    sem_resultado = client.patch("/api/aluno/perfil", json={"foto": DATA_URL}, headers=outro).json()["foto"]
    p = client.post(f"/api/desafio/{treino_hoje['desafio']['id']}/pontuacao",
                    json={"aluno_nome": nome, "valor": "50"}, headers=admin).json()

    assert client.get("/api/ranking/fotos").status_code == 401          # foto só para quem entrou no app
    fotos_ranking = client.get("/api/ranking/fotos", headers=outro).json()
    assert fotos_ranking[str(p["aluno_id"])] == url
    assert sem_resultado not in fotos_ranking.values()                  # quem nunca pontuou não aparece

    client.patch("/api/aluno/perfil", json={"foto": ""}, headers=aluno)  # tirou a foto do perfil: sai do ranking
    assert str(p["aluno_id"]) not in client.get("/api/ranking/fotos", headers=outro).json()
