"""Backup do banco: cópia consistente, rotação, antes de apagar e download."""
import sqlite3

import backup


def conta_alunos(caminho):
    con = sqlite3.connect(caminho)
    try:
        return con.execute("select count(*) from alunos").fetchone()[0]
    finally:
        con.close()


def test_backup_e_um_banco_valido(client, novo_aluno):
    novo_aluno()
    caminho = backup.fazer_backup("teste")
    assert open(caminho, "rb").read(15) == b"SQLite format 3"
    assert conta_alunos(caminho) >= 1


def test_guarda_so_os_mais_recentes(client, monkeypatch):
    monkeypatch.setattr(backup, "MANTER", 3)
    for i in range(5):
        backup.fazer_backup(f"rot{i}")
    assert len(backup.listar()) == 3


def test_copia_antes_de_apagar_dados(client, admin, novo_aluno):
    novo_aluno()
    antes = conta_alunos(backup.DB_PATH)
    assert antes > 0
    from conftest import SENHA_ADMIN
    assert client.post("/api/admin/reset", headers=admin).status_code == 422
    assert client.post("/api/admin/reset", headers=admin,
                       json={"senha": SENHA_ADMIN, "confirmacao": "LIBERAR"}).status_code == 200
    assert conta_alunos(backup.DB_PATH) == 0
    copia = next(b for b in backup.listar() if b["nome"].endswith("-antes-de-apagar.db"))
    assert conta_alunos(f"{backup.PASTA}/{copia['nome']}") == antes


def test_download_so_para_admin(client, admin):
    import io
    import zipfile
    from conftest import SENHA_ADMIN, ip_unico
    baixar = lambda senha, h=admin: client.post("/api/admin/backup/baixar", json={"senha": senha},
                                                headers={**h, "X-Forwarded-For": ip_unico()} if h else {"X-Forwarded-For": ip_unico()})
    r = baixar(SENHA_ADMIN)
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"] and ".zip" in r.headers["content-disposition"]
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert z.read("quadro.db")[:15] == b"SQLite format 3"      # banco + fotos/ no mesmo pacote
    assert baixar("senha-errada").status_code == 403           # celular aberto no admin não basta
    assert client.post("/api/admin/backup/baixar", json={}, headers=admin).status_code == 422
    assert baixar(SENHA_ADMIN, h=None).status_code == 401      # sem login de admin
    assert not client.get("/api/admin/backup/baixar", headers=admin).content.startswith(b"PK")   # GET antigo não entrega o zip
    assert client.get("/api/admin/backups", headers=admin).json()["backups"]
