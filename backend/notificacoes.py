"""Textos e destinatários das notificações (um lugar só para ajustar a redação).

Regras:
- título diz o assunto; o corpo diz o essencial e o que fazer;
- sem emoji/exclamação no título (o ícone e o nome do app já identificam);
- tocar abre a tela certa (url com ?tela=);
- pontuação lançada no Modo Aula NÃO notifica ninguém (virava spam);
  o resultado vai quando o ranking fecha, pessoal para quem participou.
"""
from routers.push import enviar
from tempo import hoje
from valores import ordenar

DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


def _seguro(func):
    """Notificação nunca derruba a ação que a disparou (publicar treino, aviso, ranking)."""
    import functools

    @functools.wraps(func)
    def envolto(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except Exception as e:
            print(f"[push] {func.__name__} falhou: {e}")
            return {"enviados": 0}
    return envolto


def _lista(nomes):
    nomes = [n for n in nomes if n]
    if len(nomes) <= 1:
        return "".join(nomes)
    return ", ".join(nomes[:-1]) + " e " + nomes[-1]


def _resumo(texto, limite=110):
    texto = " ".join((texto or "").split())
    return texto if len(texto) <= limite else texto[: limite - 1].rstrip() + "…"


def _primeiro_nome(nome):
    return (nome or "").split(" ")[0]


# ── treino ────────────────────────────────────────────────────────────────────

@_seguro
def treino_publicado(db, treino):
    dia = "de hoje" if treino.data == hoje() else f"de {DIAS[treino.data.weekday()]}"
    blocos = _lista([b.nome for b in treino.blocos if not b.sugestao])
    partes = [blocos] if blocos else []
    if treino.desafio:
        partes.append(f"Desafio: {treino.desafio.nome}")
    return enviar(db, f"Treino {dia}", " · ".join(partes) or "Toque para ver o treino.",
                  tag="treino", url="/?tela=treino")


# ── avisos ────────────────────────────────────────────────────────────────────

@_seguro
def aviso_criado(db, aviso):
    if aviso.categoria == "evento":
        titulo = aviso.titulo
        corpo = " · ".join(filter(None, [aviso.data_evento, "Toque para confirmar presença"]))
    elif aviso.categoria == "feriado":
        titulo = f"Feriado: {aviso.titulo}"
        corpo = _resumo(aviso.corpo) or "Toque para ver os detalhes."
    else:
        titulo = f"Aviso: {aviso.titulo}"
        corpo = _resumo(aviso.corpo) or "Toque para ver os detalhes."
    return enviar(db, titulo, corpo, tag=f"aviso-{aviso.id}", url="/?tela=avisos", imagem=aviso.foto)


# ── desafio ───────────────────────────────────────────────────────────────────

@_seguro
def ranking_fechado(db, desafio):
    """Resultado pessoal para quem participou; o pódio para os demais."""
    ranking = [p for p in ordenar(desafio.pontuacoes, desafio.menor_melhor) if (p.valor or "").strip()]
    if not ranking:
        return {"enviados": 0}
    url = "/?tela=desafio"
    tag = f"ranking-{desafio.id}"
    total = len(ranking)
    participantes = set()
    enviados = 0

    for pos, p in enumerate(ranking, start=1):
        if not p.aluno_id:
            continue                                   # visitante sem cadastro: não tem celular inscrito
        participantes.add(p.aluno_id)
        if pos == 1:
            titulo = f"{desafio.nome}: você venceu!"
        else:
            titulo = f"{desafio.nome}: você ficou em {pos}º"
        corpo = f"Seu resultado: {p.valor} · {total} participantes. Toque para ver o ranking."
        enviados += enviar(db, titulo, corpo, tag=tag, url=url, para={p.aluno_id})["enviados"]

    podio = " · ".join(f"{i}º {_primeiro_nome(p.aluno_nome)} ({p.valor})" for i, p in enumerate(ranking[:3], start=1))
    enviados += enviar(db, f"Ranking: {desafio.nome}", podio, tag=tag, url=url, exceto=participantes)["enviados"]
    return {"enviados": enviados}
