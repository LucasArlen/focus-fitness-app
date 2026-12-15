"""Data/hora no fuso da academia.

O servidor (Railway) roda em UTC: `datetime.date.today()` vira "amanhã" às 21h
no horário de Brasília, e o treino/desafio/chamada "de hoje" somem à noite.
Use sempre `hoje()` para saber qual é o dia da academia.
"""
import datetime
import os
from zoneinfo import ZoneInfo

FUSO = ZoneInfo(os.getenv("APP_TZ", "America/Sao_Paulo"))


def agora() -> datetime.datetime:
    return datetime.datetime.now(FUSO)


def hoje() -> datetime.date:
    return agora().date()
