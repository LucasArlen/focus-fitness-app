"""Login do aluno: celular reivindica o nome, código de acesso, sessão."""
import jwt
import time


def cadastro(client, nome, convite, codigo=None):
    return client.post("/api/aluno/cadastro", json={"nome": nome, "invite_code": convite, "codigo": codigo})


def test_nome_novo_entra_e_reivindica(client, convite):
    assert cadastro(client, "Joana Teste", convite).status_code == 200
    # mesmo nome em outro celular → pede código de acesso
    assert cadastro(client, "Joana Teste", convite).status_code == 409


def test_aluno_legado_reivindica_uma_vez(client, admin, convite):
    from database import SessionLocal
    from models import Aluno
    from nomes import chave_nome
    with SessionLocal() as db:                       # aluno "antigo", ainda sem celular
        db.add(Aluno(nome="Ana Silva", nome_chave=chave_nome("Ana Silva")))
        db.commit()
    assert cadastro(client, "Ana Silva", convite).status_code == 200
    assert cadastro(client, "Ana Silva", convite).status_code == 409


def test_codigo_de_acesso_do_aluno(client, convite, novo_aluno):
    nome, headers = novo_aluno()
    codigo = client.post("/api/aluno/codigo", headers=headers).json()["codigo"]
    assert cadastro(client, nome, convite, "000000").status_code == 403
    assert cadastro(client, nome, convite, codigo).status_code == 200
    assert cadastro(client, nome, convite, codigo).status_code == 403   # uso único


def test_codigo_invalida_depois_de_5_erros(client, admin, convite, novo_aluno):
    nome, _ = novo_aluno()
    codigo = client.post(f"/api/admin/alunos/{nome}/codigo", headers=admin).json()["codigo"]
    for i in range(5):
        cadastro(client, nome, convite, f"99999{i}")
    assert cadastro(client, nome, convite, codigo).status_code == 403


def test_renovar_token_dura_90_dias(client, novo_aluno):
    _, headers = novo_aluno()
    r = client.post("/api/aluno/renovar", headers=headers)
    assert r.status_code == 200
    exp = jwt.decode(r.json()["access_token"], options={"verify_signature": False})["exp"]
    assert round((exp - time.time()) / 86400) == 90


def test_protecoes(client, admin, convite, novo_aluno):
    _, aluno = novo_aluno()
    assert client.post("/api/aluno/renovar", headers=admin).status_code == 403   # admin não renova como aluno
    assert client.post("/api/aluno/codigo").status_code == 401                   # sem login
    assert client.get("/api/alunos", headers=aluno).status_code in (401, 403)    # aluno em rota de admin
    assert cadastro(client, " a ", convite).status_code == 400                    # nome curto
    assert cadastro(client, "Fulano", "convite-errado").status_code == 403
