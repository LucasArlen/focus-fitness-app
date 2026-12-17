"""Valor de uma pontuação de desafio (texto livre digitado na aba Desafio).

Aceita repetições/carga ("87", "87 reps", "45kg", "12,5") e tempo
("3:45" = 3min45s, "1:02:30" = 1h02min30s). Tempo vira segundos.
"""
import re


def valor_numerico(valor: str) -> float:
    v = (valor or "").strip().replace(",", ".")
    if re.fullmatch(r"\d+(:\d{1,2}){1,2}(\.\d+)?", v):        # mm:ss ou h:mm:ss
        segundos = 0.0
        for parte in v.split(":"):
            segundos = segundos * 60 + float(parte)
        return segundos
    m = re.search(r"\d+(\.\d+)?", v)
    return float(m.group()) if m else 0.0


def ordenar(pontuacoes, menor_melhor: bool = False):
    """Do melhor para o pior. Em desafio de tempo, menor vence (sem valor vai pro fim)."""
    if menor_melhor:
        return sorted(pontuacoes, key=lambda p: (valor_numerico(p.valor) <= 0, valor_numerico(p.valor)))
    return sorted(pontuacoes, key=lambda p: valor_numerico(p.valor), reverse=True)
