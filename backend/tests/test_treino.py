"""Treino do dia: editar sem apagar o dia, e o "hoje" no fuso da academia."""
import datetime
import pathlib

import tempo


def corpo_de(treino, desafio):
    return {
        "data": treino["data"],
        "desafio_nome": desafio,
        "blocos": [{"nome": b["nome"], "sugestao": b["sugestao"],
                    "linhas": [{"exercicio": l["exercicio"], "serie": l["serie"], "dropset": l["dropset"],
                                "video_url": l.get("video_url")} for l in b["linhas"]]}
                   for b in treino["blocos"]],
    }


def test_editar_treino_mantem_pontuacoes_chamada_e_reacoes(client, admin, treino_hoje, novo_aluno):
    nome, aluno = novo_aluno()
    desafio = client.get("/api/desafio/hoje").json()
    client.post(f"/api/desafio/{desafio['id']}/pontuacao", json={"aluno_nome": nome, "valor": "42"}, headers=admin)
    client.post(f"/api/treino/hoje/presenca/{nome}", headers=admin)
    igual = treino_hoje["blocos"][0]["linhas"][0]
    muda = treino_hoje["blocos"][0]["linhas"][1]
    for linha in (igual, muda):
        client.post("/api/reacao", json={"linha_id": linha["id"], "emoji": "💪"}, headers=aluno)

    corpo = corpo_de(treino_hoje, "Max burpees (editado)")
    corpo["blocos"][0]["linhas"][1]["exercicio"] = "Corrida estacionária"
    corpo["blocos"][1]["linhas"].append({"exercicio": "Prancha", "serie": "3x 40s", "dropset": False})
    r = client.post("/api/treino", json=corpo, headers=admin)
    assert r.status_code == 200
    assert r.json()["id"] == treino_hoje["id"]                      # atualizado no lugar

    d = client.get("/api/desafio/hoje").json()
    assert d["nome"] == "Max burpees (editado)"
    assert any(p["aluno_nome"] == nome and p["valor"] == "42" for p in d["pontuacoes"])   # pontuação mantida
    assert nome in client.get("/api/treino/hoje/presencas").json()["nomes"]
    reacoes = client.get(f"/api/reacao?linha_ids={igual['id']},{muda['id']}", headers=aluno).json()
    assert reacoes[str(igual["id"])]["meu_emoji"] == "💪"            # exercício igual: reação fica
    assert reacoes[str(muda["id"])]["meu_emoji"] is None             # exercício trocado: reação sai
    t = client.get("/api/treino/hoje").json()
    assert t["blocos"][0]["linhas"][1]["exercicio"] == "Corrida estacionária"
    assert t["blocos"][1]["linhas"][-1]["exercicio"] == "Prancha"


def test_exercicio_novo_repetido_nao_quebra(client, admin, treino_hoje):
    corpo = corpo_de(treino_hoje, "Max burpees")
    corpo["blocos"][1]["linhas"] += [{"exercicio": "Exercício Repetido", "serie": "1"},
                                    {"exercicio": "Exercício Repetido", "serie": "2"}]
    assert client.post("/api/treino", json=corpo, headers=admin).status_code == 200


def test_tirar_desafio_remove(client, admin, treino_hoje):
    assert client.post("/api/treino", json=corpo_de(treino_hoje, ""), headers=admin).status_code == 200
    assert client.get("/api/desafio/hoje").status_code == 404


def test_hoje_no_fuso_da_academia(client, admin, monkeypatch):
    # 23h30 em Brasília = 02h30 UTC do dia seguinte (o servidor do Railway roda em UTC)
    noite = datetime.datetime(2030, 3, 10, 23, 30, tzinfo=tempo.FUSO)
    monkeypatch.setattr(tempo, "agora", lambda: noite)
    corpo = {"data": "2030-03-10", "desafio_nome": "Noturno",
             "blocos": [{"nome": "Bloco", "linhas": [{"exercicio": "Remada", "serie": "3x 12"}]}]}
    assert client.post("/api/treino", json=corpo, headers=admin).status_code == 200
    assert client.get("/api/treino/hoje").json()["data"] == "2030-03-10"
    assert client.get("/api/desafio/hoje").json()["nome"] == "Noturno"


def test_rotas_nao_usam_relogio_do_servidor():
    """Guarda: 'hoje' sempre via tempo.hoje(), nunca date.today() (que é UTC no Railway)."""
    routers = pathlib.Path(__file__).resolve().parents[1] / "routers"
    culpados = [p.name for p in routers.glob("*.py") if "date.today()" in p.read_text(encoding="utf-8")]
    assert culpados == []
