"""Desafio de tempo (opcional): menor vence e fica fora da soma de reps do ranking."""
from types import SimpleNamespace

import pytest

import tempo
from valores import ordenar, valor_numerico


@pytest.mark.parametrize("texto, esperado", [
    ("87", 87), ("87 reps", 87), ("45kg", 45), ("12,5", 12.5),
    ("3:45", 225), ("0:59", 59), ("1:02:30", 3750), ("", 0), ("abc", 0),
])
def test_leitura_do_valor(texto, esperado):
    assert valor_numerico(texto) == esperado


def test_ordenacao():
    p = lambda v: SimpleNamespace(valor=v)
    reps = [p("50"), p("71"), p("62")]
    assert [x.valor for x in ordenar(reps)] == ["71", "62", "50"]
    tempos = [p("4:05"), p(""), p("3:10"), p("3:45")]
    assert [x.valor for x in ordenar(tempos, menor_melhor=True)] == ["3:10", "3:45", "4:05", ""]


def publicar(client, admin, desafio, menor_melhor):
    corpo = {"data": tempo.hoje().isoformat(), "desafio_nome": desafio, "desafio_menor_melhor": menor_melhor,
             "blocos": [{"nome": "Bloco", "linhas": [{"exercicio": "Corrida", "serie": "1 km"}]}]}
    r = client.post("/api/treino", json=corpo, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()


def test_opcao_salva_e_sai_no_desafio_e_historico(client, admin):
    publicar(client, admin, "1 km na esteira", True)
    d = client.get("/api/desafio/hoje").json()
    assert d["menor_melhor"] is True
    hist = client.get("/api/treino/historico").json()
    assert hist[0]["desafio_menor_melhor"] is True
    publicar(client, admin, "1 km na esteira", False)            # desmarcar volta ao normal
    assert client.get("/api/desafio/hoje").json()["menor_melhor"] is False


def test_tempo_fica_fora_da_soma_de_reps(client, admin, novo_aluno):
    nome, _ = novo_aluno("Corredor")
    publicar(client, admin, "1 km na esteira", True)
    d = client.get("/api/desafio/hoje").json()
    client.post(f"/api/desafio/{d['id']}/pontuacao", json={"aluno_nome": nome, "valor": "3:45"}, headers=admin)
    ranking = client.get("/api/ranking/mensal").json()
    assert all(r["nome"] != nome for r in ranking)                 # 225 segundos não viram "225 reps"
    evolucao = client.get(f"/api/ranking/aluno/{nome}").json()
    assert evolucao[-1]["valor"] == "3:45" and evolucao[-1]["menor_melhor"] is True


def test_desafio_normal_continua_somando(client, admin, novo_aluno):
    nome, _ = novo_aluno("Repetidor")
    publicar(client, admin, "Max burpees", False)
    d = client.get("/api/desafio/hoje").json()
    client.post(f"/api/desafio/{d['id']}/pontuacao", json={"aluno_nome": nome, "valor": "40"}, headers=admin)
    linha = next(r for r in client.get("/api/ranking/mensal").json() if r["nome"] == nome)
    assert linha["total"] == 40
