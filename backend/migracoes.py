"""Migração única de registros antigos. Cadastros ambíguos mantêm IDs distintos."""
from collections import defaultdict

from sqlalchemy import text

from nomes import chave_nome


def _colunas(conn, tabela):
    return [row[1] for row in conn.execute(text(f"PRAGMA table_info({tabela})")).fetchall()]


def _add(conn, tabela, coluna, tipo):
    if coluna not in _colunas(conn, tabela):
        conn.execute(text(f"ALTER TABLE {tabela} ADD COLUMN {coluna} {tipo}"))


def migrar_aluno_id(engine, antes=None):
    with engine.begin() as conn:
        # Inclui o ALTER TABLE na mesma transação dos dados no SQLite.
        conn.exec_driver_sql("BEGIN IMMEDIATE")
        # O índice final marca a conclusão da migração. Visitantes posteriores
        # não devem ser associados a novas contas a cada reinicialização.
        if conn.scalar(text("SELECT 1 FROM sqlite_master WHERE type='index' "
                            "AND name='ix_alunos_nome_chave_unico'")):
            return
        if antes and "nome_chave" not in _colunas(conn, "alunos"):
            antes("antes-aluno-id")

        _add(conn, "alunos", "nome_chave", "TEXT")
        grupos = defaultdict(list)
        exatos = {}
        for id_, nome in conn.execute(text("SELECT id, nome FROM alunos")):
            grupos[chave_nome(nome)].append(id_)
            exatos[nome] = id_
        unicos = {k: ids[0] for k, ids in grupos.items() if k and len(ids) == 1}
        for chave, id_ in unicos.items():
            conn.execute(text("UPDATE alunos SET nome_chave=:c WHERE id=:id"),
                         {"c": chave, "id": id_})

        for tabela, campo, manter in (("presencas", "treino_id", "MIN"),
                                       ("confirmacoes", "aviso_id", "MIN"),
                                       ("pontuacoes", "desafio_id", "MAX")):
            _add(conn, tabela, "aluno_id", "INTEGER")
            rows = conn.execute(text(f"SELECT id, aluno_nome FROM {tabela} WHERE aluno_id IS NULL")).all()
            for id_, nome in rows:
                aluno_id = exatos.get(nome) or unicos.get(chave_nome(nome))
                if aluno_id:
                    conn.execute(text(f"UPDATE {tabela} SET aluno_id=:a, "
                                      "aluno_nome=(SELECT nome FROM alunos WHERE id=:a) WHERE id=:id"),
                                 {"a": aluno_id, "id": id_})

            # Uma presença/confirmação por aluno e a última pontuação do desafio.
            conn.execute(text(f"""
                DELETE FROM {tabela} WHERE aluno_id IS NOT NULL AND id NOT IN (
                    SELECT {manter}(id) FROM {tabela} WHERE aluno_id IS NOT NULL
                    GROUP BY {campo}, aluno_id)
            """))
            conn.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS ux_{tabela}_aluno "
                              f"ON {tabela} (aluno_id, {campo})"))
        conn.execute(text("CREATE UNIQUE INDEX ix_alunos_nome_chave_unico ON alunos (nome_chave)"))
