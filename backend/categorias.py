"""Treino e ranking por categoria: "M" (homens / masculino) e "F" (mulheres / feminino).

No dia em que o admin monta dois treinos, cada bloco é de um deles; nos outros dias o
bloco fica sem categoria e vale para todos. No aluno, None = o instrutor ainda não
definiu em qual ranking ele entra (definido uma vez, ao anotar o primeiro resultado).
"""
PLURAL = {"M": "Homens", "F": "Mulheres"}
RANKING = {"M": "Masculino", "F": "Feminino"}


def vale_para(bloco, sexo) -> bool:
    """O bloco aparece para esse aluno? Sem categoria definida, vê todos."""
    return not sexo or not bloco.publico or bloco.publico == sexo


def por_categoria(pontuacoes) -> list:
    """[(sexo, [pontuações])], só com as categorias que têm alguém; sem categoria vai por último."""
    grupos = [(s, [p for p in pontuacoes if p.sexo == s]) for s in ("M", "F", None)]
    return [(s, itens) for s, itens in grupos if itens]


def carga_de(desafio, sexo):
    return {"M": desafio.carga_m, "F": desafio.carga_f}.get(sexo)
