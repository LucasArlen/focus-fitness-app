"""Varredura das rotas: aluno e admin respondem sem erro."""
import datetime

import pytest

ROTAS_PUBLICAS = [
    "/api/academia/status", "/api/treino/historico", "/api/ranking/anual",
    "/api/ranking/mensal", "/api/avisos", "/api/banco/exercicios", "/api/push/vapid-key",
]


@pytest.mark.parametrize("rota", ROTAS_PUBLICAS)
def test_rotas_publicas(client, rota):
    assert client.get(rota).status_code == 200


def test_jornada_do_aluno(client, treino_hoje, novo_aluno, admin):
    nome, aluno = novo_aluno()
    assert client.get("/api/treino/hoje").status_code == 200
    assert client.get("/api/desafio/hoje").status_code == 200
    assert client.get("/api/aluno/perfil", headers=aluno).json()["nome"] == nome
    assert client.patch("/api/aluno/perfil", json={"foto": "data:image/jpeg;base64,AAAA"}, headers=aluno).status_code == 200
    linha = treino_hoje["blocos"][0]["linhas"][0]["id"]
    assert client.post("/api/reacao", json={"linha_id": linha, "emoji": "🔥"}, headers=aluno).json()["acao"] == "adicionada"
    assert client.post("/api/reacao", json={"linha_id": linha, "emoji": "🔥"}, headers=aluno).json()["acao"] == "removida"

    fim = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
    evento = client.post("/api/avisos", json={"titulo": "Aulão", "categoria": "evento", "expira_em": fim}, headers=admin).json()
    assert client.post(f"/api/avisos/{evento['id']}/confirmar", headers=aluno).json()["confirmado"] is True
    assert client.delete(f"/api/avisos/{evento['id']}", headers=admin).status_code == 200


def test_jornada_do_admin(client, admin, treino_hoje, novo_aluno):
    nome, _ = novo_aluno()
    hoje = treino_hoje["data"]
    assert client.get(f"/api/treino/semana?data={hoje}", headers=admin).status_code == 200
    assert client.get(f"/api/treino/data/{hoje}", headers=admin).status_code == 200
    assert client.post(f"/api/treino/hoje/presenca/{nome}", headers=admin).status_code == 200
    assert any(a["nome"] == nome and a["presente"] for a in client.get("/api/treino/hoje/chamada", headers=admin).json())
    assert client.delete(f"/api/treino/hoje/presenca/{nome}", headers=admin).status_code == 200
    assert client.put("/api/academia/status", json={"ativo": True, "status": "cheio"}, headers=admin).status_code == 200
    assert client.put(f"/api/admin/alunos/{nome}/apelido", json={"apelido": "QA"}, headers=admin).status_code == 200
    lista = client.get(f"/api/alunos?q={nome}", headers=admin).json()
    assert lista["total"] == 1 and lista["alunos"][0]["apelido"] == "QA"
    desafio = client.get("/api/desafio/hoje").json()
    p = client.post(f"/api/desafio/{desafio['id']}/pontuacao", json={"aluno_nome": nome, "valor": "50"}, headers=admin).json()
    assert client.delete(f"/api/pontuacao/{p['id']}", headers=admin).status_code == 200
