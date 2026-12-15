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
    assert client.post("/api/admin/reset", headers=admin).status_code == 200
    assert conta_alunos(backup.DB_PATH) == 0
    copia = next(b for b in backup.listar() if b["nome"].endswith("-antes-de-apagar.db"))
    assert conta_alunos(f"{backup.PASTA}/{copia['nome']}") == antes


def test_download_so_para_admin(client, admin):
    import io
    import zipfile
    r = client.get("/api/admin/backup/baixar", headers=admin)
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"] and ".zip" in r.headers["content-disposition"]
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert z.read("quadro.db")[:15] == b"SQLite format 3"      # banco + fotos/ no mesmo pacote
    assert client.get("/api/admin/backup/baixar").status_code == 401
    assert client.get("/api/admin/backups", headers=admin).json()["backups"]
