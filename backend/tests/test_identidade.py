from datetime import date, datetime

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

import tempo
from database import Base
from migracoes import migrar_aluno_id
from models import Aluno, Presenca, Treino
from nomes import achar_aluno


def test_migracao_preserva_contas_e_vincula_historico_uma_vez():
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE alunos (id INTEGER PRIMARY KEY, nome TEXT)")
        conn.exec_driver_sql("INSERT INTO alunos VALUES (1,'Ana'),(2,'Ána'),(3,'João Lima')")
        for tabela, campo in [("presencas", "treino_id"), ("pontuacoes", "desafio_id"),
                               ("confirmacoes", "aviso_id")]:
            conn.exec_driver_sql(f"CREATE TABLE {tabela} (id INTEGER PRIMARY KEY, {campo} INTEGER, aluno_nome TEXT)")
            conn.exec_driver_sql(f"""INSERT INTO {tabela} VALUES
                (1,1,'Ana'),(2,1,'Ána'),(3,1,'ANA'),(4,1,'joao  lima'),(5,1,'João Lima'),(6,1,'Visitante')""")
    backups = []
    migrar_aluno_id(engine, backups.append)
    with engine.begin() as conn:
        conn.exec_driver_sql("INSERT INTO alunos VALUES (4,'Visitante','visitante')")
    migrar_aluno_id(engine, backups.append)
    assert backups == ["antes-aluno-id"]
    with engine.connect() as conn:
        assert conn.scalar(text("SELECT count(*) FROM alunos")) == 4
        for tabela in ("presencas", "pontuacoes", "confirmacoes"):
            rows = conn.exec_driver_sql(f"SELECT id, aluno_id, aluno_nome FROM {tabela} ORDER BY id").all()
            assert rows == [(1, 1, "Ana"), (2, 2, "Ána"), (3, None, "ANA"),
                            (5 if tabela == "pontuacoes" else 4, 3, "João Lima"), (6, None, "Visitante")]


def test_homonimos_legados_exigem_grafia_exata():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Aluno(nome="José"), Aluno(nome="Jose")])
        db.commit()
        migrar_aluno_id(engine)
        assert achar_aluno(db, "José").id != achar_aluno(db, "Jose").id
        with pytest.raises(HTTPException) as erro:
            achar_aluno(db, "JOSE")
        assert erro.value.status_code == 400


def test_login_e_resultados_por_id(client, convite, admin, treino_hoje, novo_aluno):
    nome, aluno = novo_aluno("José Lima")
    variante = nome.replace("José Lima", "JOSE   lima")
    dados = {"nome": variante, "invite_code": convite}
    assert client.post("/api/aluno/cadastro", json=dados).status_code == 409
    dados["codigo"] = client.post("/api/aluno/codigo", headers=aluno).json()["codigo"]
    login = client.post("/api/aluno/cadastro", json=dados).json()
    assert login["nome"] == nome
    assert login["aluno_id"] == client.post("/api/aluno/renovar", headers=aluno).json()["aluno_id"]

    desafio = client.get("/api/desafio/hoje").json()
    url = f"/api/desafio/{desafio['id']}/pontuacao"
    for grafia, valor in [(nome, "12"), (variante, "15")]:
        score = client.post(url, headers=admin, json={"aluno_nome": grafia, "valor": valor}).json()
        assert score["aluno_id"] == login["aluno_id"] and score["aluno_nome"] == nome
    for periodo in ("mensal", "anual"):
        ranking = client.get(f"/api/ranking/{periodo}").json()
        itens = [a for a in ranking if a["aluno_id"] == login["aluno_id"]]
        assert len(itens) == 1 and itens[0]["total"] == 15 and itens[0]["participacoes"] == 1
    assert client.get(f"/api/ranking/aluno/{variante}").json()[0]["valor"] == "15"
    hist = client.get("/api/treino/historico", params={"aluno": variante}).json()
    assert next(t for t in hist if t["id"] == treino_hoje["id"])["meu_resultado"] == "15"
    client.delete(f"/api/pontuacao/{score['id']}", headers=admin)


def test_frequencia_so_pela_chamada(client, admin, treino_hoje, novo_aluno):
    nome, aluno = novo_aluno("Cláudia")
    _, outro = novo_aluno()
    url = "/api/aluno/frequencia"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=admin).status_code == 403
    for _ in range(2):
        assert client.get(url, headers=aluno).json()["total"] == 0
    for grafia in [nome, nome.replace("Cláudia", "CLAUDIA")]:
        assert client.post(f"/api/treino/hoje/presenca/{grafia}", headers=admin).status_code == 200
    assert client.get(url, headers=aluno).json() == dict(mes=1, ano=1, total=1, treinos_seguidos=1)
    assert client.get(url, headers=outro).json()["total"] == 0
    client.delete(f"/api/treino/hoje/presenca/{nome}", headers=admin)
    assert client.get(url, headers=aluno).json()["total"] == 0


def test_sequencia_por_treinos_publicados(monkeypatch):
    from routers.aluno import frequencia
    monkeypatch.setattr(tempo, "agora", lambda: datetime(2040, 2, 5, tzinfo=tempo.FUSO))
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(Aluno(id=1, nome="Ana"))
        for i, dia in enumerate(["2039-12-28", "2039-12-29", "2039-12-31", "2040-01-29",
                                 "2040-02-01", "2040-02-02", "2040-02-05", "2040-02-06"], 1):
            db.add(Treino(id=i, data=date.fromisoformat(dia), publicado=i != 5))
            if i not in (2, 7):
                db.add(Presenca(treino_id=i, aluno_id=1, aluno_nome="Ana"))
        db.commit()
        user = {"role": "aluno", "sub": "1"}
        assert frequencia(db, user) == dict(mes=1, ano=2, total=4, treinos_seguidos=3)
        db.add(Presenca(treino_id=7, aluno_id=1, aluno_nome="Ana"))
        db.commit()
        assert frequencia(db, user) == dict(mes=2, ano=3, total=5, treinos_seguidos=4)


def test_fluxo_do_painel_por_id(client, admin, treino_hoje, novo_aluno):
    nome, aluno = novo_aluno("Márcia")
    _, outro = novo_aluno()
    cadastro = client.get("/api/alunos", params={"q": nome}, headers=admin).json()["alunos"][0]
    id_ = cadastro["aluno_id"]
    base = f"/api/admin/alunos/id/{id_}"
    assert client.put(base + "/apelido", json={"apelido": "Má"}, headers=admin).status_code == 200
    assert len(client.post(base + "/codigo", headers=admin).json()["codigo"]) == 6
    chamada = f"/api/treino/hoje/presenca/id/{id_}"
    assert client.post(chamada, headers=aluno).status_code == 401
    for _ in range(2):
        assert client.post(chamada, headers=admin).json()["presente"]
    lista = client.get("/api/treino/hoje/chamada", headers=admin).json()
    assert next(a for a in lista if a["aluno_id"] == id_)["presente"]
    desafio = client.get("/api/desafio/hoje").json()
    score = client.post(f"/api/desafio/{desafio['id']}/pontuacao", headers=admin,
                        json={"aluno_id": id_, "valor": "24"}).json()
    assert score["aluno_nome"] == nome
    assert client.get(f"/api/ranking/id/{id_}").json()[0]["valor"] == "24"
    for headers, presente in [(aluno, True), (outro, False)]:
        hist = client.get("/api/aluno/historico", headers=headers).json()
        item = next(t for t in hist if t["id"] == treino_hoje["id"])
        assert item["presente"] is presente
        assert item["meu_resultado"] == ("24" if presente else None)
    assert not client.delete(chamada, headers=admin).json()["presente"]
    client.delete(f"/api/pontuacao/{score['id']}", headers=admin)

    evento = client.post("/api/avisos", headers=admin, json={
        "titulo": "Evento QA", "categoria": "evento", "expira_em": tempo.hoje().isoformat()
    }).json()
    confirmar = f"/api/avisos/{evento['id']}/confirmar"
    assert client.post(confirmar, headers=aluno).json()["confirmado"]
    avisos = client.get("/api/avisos").json()
    confs = next(a for a in avisos if a["id"] == evento["id"])["confirmacoes"]
    assert confs == [{"aluno_id": id_, "aluno_nome": nome}]
    assert not client.post(confirmar, headers=aluno).json()["confirmado"]
