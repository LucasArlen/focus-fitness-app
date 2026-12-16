"""Treino e ranking por categoria: "M" (homens / masculino) e "F" (mulheres / feminino).

None quer dizer "vale para todos" num bloco e "ainda não escolheu" num aluno.
"""
PLURAL = {"M": "Homens", "F": "Mulheres"}
RANKING = {"M": "Masculino", "F": "Feminino"}


def vale_para(bloco, sexo) -> bool:
    """O bloco aparece para esse aluno? Quem ainda não escolheu vê todos."""
    return not sexo or not bloco.publico or bloco.publico == sexo


def por_categoria(pontuacoes) -> list:
    """[(sexo, [pontuações])], só com as categorias que têm alguém; sem categoria vai por último."""
    grupos = [(s, [p for p in pontuacoes if p.sexo == s]) for s in ("M", "F", None)]
    return [(s, itens) for s, itens in grupos if itens]


def carga_de(desafio, sexo):
    return {"M": desafio.carga_m, "F": desafio.carga_f}.get(sexo)
