"""Remover um aluno: sai tudo dele, os outros ficam, e o celular dele não volta sozinho."""
import datetime

import tempo
from database import SessionLocal
from models import Aluno, Confirmacao, Pontuacao, Presenca, PushSubscription, Reacao


def _id(nome):
    with SessionLocal() as db:
        return db.query(Aluno).filter(Aluno.nome == nome).one().id


def _linhas(aluno_id):
    with SessionLocal() as db:
        return [db.query(m).filter(m.aluno_id == aluno_id).count()
                for m in (Pontuacao, Presenca, Reacao, Confirmacao, PushSubscription)]


def test_remove_tudo_do_aluno_e_so_dele(client, admin, treino_hoje, novo_aluno):
    desafio = client.get("/api/desafio/hoje").json()["id"]
    linha = treino_hoje["blocos"][0]["linhas"][0]["id"]
    evento = client.post("/api/avisos", headers=admin, json={
        "titulo": "Aulão", "categoria": "evento", "data_evento": "Sábado",
        "expira_em": (tempo.hoje() + datetime.timedelta(days=3)).isoformat()}).json()["id"]
    ids, logins = [], []
    for i in range(2):
        nome, h = novo_aluno("Remover")
        aid = _id(nome)
        client.post(f"/api/desafio/{desafio}/pontuacao", json={"aluno_id": aid, "aluno_nome": nome, "valor": "10"}, headers=admin)
        with SessionLocal() as db:                           # presença da chamada antiga
            db.add(Presenca(treino_id=treino_hoje["id"], aluno_id=aid, aluno_nome=nome))
            db.commit()
        client.post("/api/reacao", json={"linha_id": linha, "emoji": "💪"}, headers=h)
        client.post(f"/api/avisos/{evento}/confirmar", headers=h)
        client.post("/api/push/subscribe", json={"endpoint": f"http://127.0.0.1:9/{aid}", "keys": {}}, headers=h)
        ids.append(aid)
        logins.append(h)
    foto = client.patch("/api/aluno/perfil", headers=logins[0],
                        json={"foto": "data:image/jpeg;base64,/9j/AA=="}).json()["foto"]
    assert _linhas(ids[0]) == _linhas(ids[1]) == [1, 1, 1, 1, 1]

    assert client.delete(f"/api/admin/alunos/id/{ids[0]}", headers=logins[1]).status_code == 401   # só o admin
    assert client.delete(f"/api/admin/alunos/id/{ids[0]}", headers=admin).status_code == 200
    assert client.delete(f"/api/admin/alunos/id/{ids[0]}", headers=admin).status_code == 404
    assert _linhas(ids[0]) == [0, 0, 0, 0, 0]
    assert _linhas(ids[1]) == [1, 1, 1, 1, 1]
    assert client.get(foto).status_code == 404
    assert client.post("/api/reacao", json={"linha_id": linha, "emoji": "💪"}, headers=logins[0]).status_code == 401
    client.delete(f"/api/avisos/{evento}", headers=admin)
    client.request("DELETE", "/api/push/unsubscribe", json={"endpoint": f"http://127.0.0.1:9/{ids[1]}", "keys": {}})


def test_celular_do_removido_nao_vira_outro_aluno(client, admin, convite, novo_aluno):
    nome, login = novo_aluno("Saiu")                     # o último cadastrado: o SQLite reaproveitaria o id
    antigo = _id(nome)
    client.delete(f"/api/admin/alunos/id/{antigo}", headers=admin)
    novos = [novo_aluno("Entrou")[0] for _ in range(2)]
    assert [_id(n) for n in novos] == [antigo + 1, antigo + 2]
    assert client.post("/api/aluno/renovar", headers=login).status_code == 401

    # o login automático do app não recria o cadastro; a pessoa, digitando o convite, pode voltar
    corpo = {"nome": nome, "invite_code": convite}
    assert client.post("/api/aluno/cadastro", json={**corpo, "so_entrar": True}).status_code == 404
    assert client.post("/api/aluno/cadastro", json=corpo).status_code == 200
