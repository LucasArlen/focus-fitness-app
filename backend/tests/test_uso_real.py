"""Defeitos que só apareceriam com a turma usando de verdade."""
import datetime
from concurrent.futures import ThreadPoolExecutor

import tempo


def test_turma_inteira_entrando_junto(client, convite):
    """Cada entrada usa duas conexões com o banco: com limite, 40 ao mesmo tempo travavam."""
    import threading
    juntos = threading.Barrier(40)

    def entrar(i):
        juntos.wait()
        return client.post("/api/aluno/cadastro", json={"nome": f"Lancamento {i}", "invite_code": convite}).status_code

    with ThreadPoolExecutor(40) as ex:
        assert set(ex.map(entrar, range(40))) == {200}


def test_trocar_de_emoji_nao_conta_duas_vezes(client, novo_aluno, treino_hoje):
    _, aluno = novo_aluno()
    linha = treino_hoje["blocos"][0]["linhas"][1]["id"]
    reagir = lambda e: client.post("/api/reacao", json={"linha_id": linha, "emoji": e}, headers=aluno)
    ver = lambda: client.get(f"/api/reacao?linha_ids={linha}", headers=aluno).json()[str(linha)]
    antes = ver()["contagens"]
    reagir("🔥")
    reagir("💪")
    depois = ver()
    assert depois["meu_emoji"] == "💪"
    assert sum(depois["contagens"].values()) == sum(antes.values()) + 1
    reagir("💪")
    assert ver()["meu_emoji"] is None


def test_semana_publicada_de_uma_vez(client, admin, novo_aluno, treino_hoje, monkeypatch):
    """Folga no meio da semana: mostra o treino mais perto, e o histórico não traz os futuros."""
    _, aluno = novo_aluno()
    hoje = tempo.hoje()
    dia = lambda n: (hoje + datetime.timedelta(days=n)).isoformat()
    for n in (404, 402, 406):                  # bem longe dos treinos criados por outros testes
        client.post("/api/treino", headers=admin, json={
            "data": dia(n), "blocos": [{"nome": "A", "linhas": [{"exercicio": "Corda", "serie": "1x"}]}]})
    datas = [t["data"] for t in client.get("/api/aluno/historico", headers=aluno).json()]
    assert datas and max(datas) <= hoje.isoformat()

    import routers.treino
    monkeypatch.setattr(routers.treino, "hoje_academia", lambda: hoje + datetime.timedelta(days=401))
    assert client.get("/api/treino/ultimo").json()["data"] == dia(402)
    monkeypatch.setattr(routers.treino, "hoje_academia", lambda: hoje + datetime.timedelta(days=20000))   # nada pela frente: o último
    assert client.get("/api/treino/ultimo").json()["data"] >= dia(406)
