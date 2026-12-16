"""Movimento da academia: mostra quando foi informado e sai do ar sozinho quando fica velho."""
import datetime

import pytest

import routers.academia as academia
from tempo import FUSO


@pytest.fixture
def relogio(monkeypatch):
    def marcar(*dia_e_hora):
        monkeypatch.setattr(academia, "agora", lambda: datetime.datetime(*dia_e_hora, tzinfo=FUSO))
    return marcar


def informar(client, admin, status, ativo=True):
    r = client.put("/api/academia/status", json={"ativo": ativo, "status": status}, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()


def ver(client):
    return client.get("/api/academia/status").json()


def test_informa_horario_e_expira_em_duas_horas(client, admin, relogio):
    relogio(2030, 5, 10, 18, 40)
    s = informar(client, admin, "cheio")
    assert s["ativo"] is True
    assert datetime.datetime.fromisoformat(s["atualizado_em"]) == datetime.datetime(2030, 5, 10, 18, 40, tzinfo=FUSO)
    assert datetime.datetime.fromisoformat(s["expira_em"]) == datetime.datetime(2030, 5, 10, 20, 40, tzinfo=FUSO)

    relogio(2030, 5, 10, 20, 39)
    assert ver(client)["ativo"] is True
    relogio(2030, 5, 10, 20, 40)
    s = ver(client)
    assert s["ativo"] is False and s["expirado"] is True


def test_tocar_de_novo_renova(client, admin, relogio):
    relogio(2030, 5, 10, 18, 0)
    informar(client, admin, "cheio")
    relogio(2030, 5, 10, 19, 30)
    informar(client, admin, "cheio")
    relogio(2030, 5, 10, 21, 0)
    assert ver(client)["ativo"] is True


def test_fechada_vale_ate_o_fim_do_dia(client, admin, relogio):
    relogio(2030, 5, 10, 14, 0)
    informar(client, admin, "fechado")
    relogio(2030, 5, 10, 23, 59)
    assert ver(client)["ativo"] is True
    relogio(2030, 5, 11, 0, 0)
    assert ver(client)["ativo"] is False


def test_desligado_nao_conta_como_expirado(client, admin, relogio):
    relogio(2030, 5, 10, 14, 0)
    informar(client, admin, "cheio", ativo=False)
    relogio(2030, 5, 12, 14, 0)
    s = ver(client)
    assert s["ativo"] is False and s["expirado"] is False


def test_status_antigo_sem_horario_nao_aparece(client):
    from database import SessionLocal
    from models import AcademiaStatus
    db = SessionLocal()
    try:
        row = db.get(AcademiaStatus, 1) or AcademiaStatus(id=1)
        row.ativo, row.status, row.atualizado_em = True, "cheio", None
        db.add(row)
        db.commit()
    finally:
        db.close()
    s = ver(client)
    assert s["ativo"] is False and s["expirado"] is True and s["atualizado_em"] is None
