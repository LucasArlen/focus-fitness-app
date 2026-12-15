"""Código de convite da academia.

O código é digitado à mão (o admin gera no celular e o aluno digita no mesmo
aparelho, sem como escanear a própria tela). Por isso:
- códigos novos usam só letras maiúsculas e números sem ambiguidade
  (sem O/0, I/l/1), 6 caracteres;
- a comparação ignora maiúsculas, espaços, hífens e trata O=0 e I=l=1,
  para aceitar também os códigos antigos digitados com essas confusões.
"""
import secrets

ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def gerar_codigo() -> str:
    return "".join(secrets.choice(ALFABETO) for _ in range(6))


def normalizar(codigo: str) -> str:
    c = (codigo or "").strip().upper()
    for ignorar in (" ", "-", "_"):
        c = c.replace(ignorar, "")
    return c.replace("O", "0").replace("I", "1").replace("L", "1")


def confere(digitado: str, valido: str) -> bool:
    a, b = normalizar(digitado), normalizar(valido)
    return bool(a) and secrets.compare_digest(a, b)
