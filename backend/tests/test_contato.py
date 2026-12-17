def test_contato_para_problemas(client, admin, novo_aluno):
    _, aluno = novo_aluno()
    assert client.get("/api/contato").status_code == 401
    assert client.get("/api/contato", headers=aluno).json() == {"whatsapp": ""}
    assert client.put("/api/contato", json={"whatsapp": "85999990000"}, headers=aluno).status_code in (401, 403)

    for digitado in ("(85) 99999-0000", "+55 85 99999-0000", "085999990000"):
        r = client.put("/api/contato", json={"whatsapp": digitado}, headers=admin)
        assert r.json() == {"whatsapp": "5585999990000"}
    assert client.get("/api/contato", headers=aluno).json() == {"whatsapp": "5585999990000"}

    for errado in ("99999-0000", "123", "4985999990000"):
        assert client.put("/api/contato", json={"whatsapp": errado}, headers=admin).status_code == 400
    assert client.put("/api/contato", json={"whatsapp": ""}, headers=admin).json() == {"whatsapp": ""}
