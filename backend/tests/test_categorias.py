"""Dia com dois treinos (homens e mulheres), cargas do desafio e ranking por categoria."""
import sqlite3

import tempo


def entrar(client, admin, convite, nome, sexo=None):
    """Aluno novo; a categoria é o instrutor que define."""
    r = client.post("/api/aluno/cadastro", json={"nome": nome, "invite_code": convite}).json()
    if sexo:
        definir(client, admin, r["aluno_id"], sexo)
    return r


def definir(client, admin, aluno_id, sexo):
    return client.put(f"/api/admin/alunos/id/{aluno_id}/sexo", json={"sexo": sexo}, headers=admin)


def publicar(client, admin, **extra):
    corpo = {"data": tempo.hoje().isoformat(), "desafio_nome": "Supino", "blocos": [
        {"nome": "Aquecimento", "linhas": [{"exercicio": "Corda", "serie": "3x 1min"}]},
        {"nome": "Peito", "publico": "M", "linhas": [{"exercicio": "Supino", "serie": "4x 8"}, {"exercicio": "Crucifixo", "serie": "3x 12"}]},
        {"nome": "Glúteo", "publico": "F", "linhas": [{"exercicio": "Elevação", "serie": "4x 12"}]},
    ], **extra}
    r = client.post("/api/treino", json=corpo, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()


def test_so_o_instrutor_define_a_categoria(client, admin, convite):
    r = client.post("/api/aluno/cadastro", json={"nome": "Categoria Do Instrutor", "invite_code": convite, "sexo": "F"}).json()
    assert r["sexo"] is None                                                        # não se escolhe no cadastro
    h = {"Authorization": f"Bearer {r['access_token']}"}
    client.patch("/api/aluno/perfil", json={"sexo": "F"}, headers=h)                # nem no perfil
    assert client.get("/api/aluno/perfil", headers=h).json()["sexo"] is None

    rota = f"/api/admin/alunos/id/{r['aluno_id']}/sexo"
    assert client.put(rota, json={"sexo": "M"}, headers=h).status_code == 401
    assert client.put(rota, json={"sexo": "X"}, headers=admin).status_code == 422
    assert definir(client, admin, r["aluno_id"], "M").json()["sexo"] == "M"
    assert client.post("/api/aluno/renovar", headers=h).json()["sexo"] == "M"       # chega ao celular sozinho


def test_dois_treinos_no_dia_e_cargas(client, admin, convite):
    t = publicar(client, admin, desafio_carga_m=" 40 kg ", desafio_carga_f="25 kg")
    assert [b["publico"] for b in t["blocos"]] == [None, "M", "F"]
    d = client.get("/api/desafio/hoje").json()
    assert (d["carga_m"], d["carga_f"]) == ("40 kg", "25 kg")

    # o histórico conta só o que vale para o aluno
    for nome, sexo, blocos, exercicios in (("Hist H", "M", 2, 3), ("Hist M", "F", 2, 2), ("Hist S", None, 3, 4)):
        h = {"Authorization": f"Bearer {entrar(client, admin, convite, nome, sexo)['access_token']}"}
        item = client.get("/api/aluno/historico", headers=h).json()[0]
        assert (item["total_blocos"], item["total_exercicios"]) == (blocos, exercicios)
        assert item["separado"] is True

    t = publicar(client, admin)                                                      # tirar a carga limpa
    assert t["desafio"]["carga_m"] is None and t["desafio"]["carga_f"] is None

    publicar(client, admin, blocos=[{"nome": "Único", "linhas": []}])                # voltar para um treino só
    item = client.get("/api/treino/historico").json()[0]
    assert item["separado"] is False and item["total_blocos"] == 1


def test_ranking_leva_a_categoria_do_cadastro(client, admin, convite):
    publicar(client, admin)
    d = client.get("/api/desafio/hoje").json()
    lancar = lambda **c: client.post(f"/api/desafio/{d['id']}/pontuacao", json=c, headers=admin).json()
    ela = entrar(client, admin, convite, "Rank Ela", "F")
    sem = entrar(client, admin, convite, "Rank Sem")

    assert lancar(aluno_id=ela["aluno_id"], valor="30", sexo="M")["sexo"] == "F"     # o cadastro manda
    assert lancar(aluno_id=sem["aluno_id"], valor="20")["sexo"] is None
    assert lancar(aluno_nome="Visitante Rank", valor="10", sexo="M")["sexo"] == "M"
    assert lancar(aluno_nome="Visitante Rank", valor="12")["sexo"] == "M"            # corrigir o valor não apaga

    mensal = {r["nome"]: r["sexo"] for r in client.get("/api/ranking/mensal").json()}
    assert (mensal["Rank Ela"], mensal["Rank Sem"], mensal["Visitante Rank"]) == ("F", None, "M")

    # corrigir o aluno corrige os resultados já lançados
    definir(client, admin, sem["aluno_id"], "M")
    pontos = {p["aluno_nome"]: p["sexo"] for p in client.get("/api/desafio/hoje").json()["pontuacoes"]}
    assert pontos["Rank Sem"] == "M"
    anual = {r["nome"]: r["sexo"] for r in client.get("/api/ranking/anual").json()}
    assert anual["Rank Sem"] == "M"


def test_banco_antigo_ganha_as_colunas(tmp_dir):
    """A migração do início é o que o banco de produção vai passar."""
    import main
    banco = sqlite3.connect(tmp_dir / "quadro.db")
    novas = [("alunos", "sexo"), ("blocos", "publico"), ("desafios", "carga_m"), ("desafios", "carga_f"), ("pontuacoes", "sexo_visitante")]
    colunas = lambda t: [c[1] for c in banco.execute(f"PRAGMA table_info({t})")]
    antes = banco.execute("select count(*) from alunos").fetchone()
    for tabela, coluna in novas:
        banco.execute(f"ALTER TABLE {tabela} DROP COLUMN {coluna}")
    banco.commit()
    main._auto_migrate()
    main._auto_migrate()                                                             # rodar de novo não quebra
    assert all(coluna in colunas(tabela) for tabela, coluna in novas)
    assert banco.execute("select count(*) from alunos").fetchone() == antes
    banco.close()
