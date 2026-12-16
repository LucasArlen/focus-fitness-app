"""Textos e destinatários das notificações (um lugar só para ajustar a redação).

Regras:
- título diz o assunto; o corpo diz o essencial e o que fazer;
- o envio é em segundo plano: publicar não espera os celulares;
- sem emoji/exclamação no título (o ícone e o nome do app já identificam);
- tocar abre a tela certa (url com ?tela=);
- pontuação lançada no Modo Aula NÃO notifica ninguém (virava spam);
  o resultado vai quando o ranking fecha, pessoal para quem participou.
"""
import datetime

from categorias import RANKING, carga_de, por_categoria, vale_para
from models import Aluno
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
            func(*args, **kwargs)
        except Exception as e:
            print(f"[push] {func.__name__} falhou: {e}")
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

def _texto_treino(treino, sexo):
    def blocos_de(s):
        return _lista([b.nome for b in treino.blocos if not b.sugestao and vale_para(b, s)])

    if not sexo and any(b.publico for b in treino.blocos):      # dois treinos e não sabemos qual é o dele
        partes = ["Treinos diferentes para homens e mulheres"]
    else:
        partes = [blocos_de(sexo)] if blocos_de(sexo) else []
    if treino.desafio:
        carga = carga_de(treino.desafio, sexo)
        partes.append(f"Desafio: {treino.desafio.nome}" + (f" ({carga})" if carga else ""))
    return " · ".join(partes) or "Toque para ver o treino."


@_seguro
def treino_publicado(db, treino):
    """Cada aluno recebe os blocos e a carga da categoria dele, se o treino tiver diferença."""
    semana = DIAS[treino.data.weekday()]
    if treino.data == hoje() + datetime.timedelta(days=1):
        # o dia da semana evita confusão se a pessoa só vir a notificação na manhã seguinte
        titulo = f"Treino de amanhã, {semana}, já disponível"
        opcoes = {"tag": "treino-amanha", "url": f"/?tela=treino&dia={treino.data.isoformat()}"}
    else:
        titulo = "Treino de hoje" if treino.data == hoje() else f"Treino de {semana}"
        opcoes = {"tag": "treino", "url": "/?tela=treino"}
    geral = _texto_treino(treino, None)
    avisados = set()
    for sexo in ("M", "F"):
        texto = _texto_treino(treino, sexo)
        if texto == geral:
            continue
        ids = {i for (i,) in db.query(Aluno.id).filter(Aluno.sexo == sexo)}
        if ids:
            enviar(db, titulo, texto, para=ids, **opcoes)
            avisados |= ids
    enviar(db, titulo, geral, exceto=avisados, **opcoes)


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
    enviar(db, titulo, corpo, tag=f"aviso-{aviso.id}", url="/?tela=avisos", imagem=aviso.foto)


# ── desafio ───────────────────────────────────────────────────────────────────

@_seguro
def ranking_fechado(db, desafio):
    """Resultado pessoal para quem participou, na categoria dele; os pódios para os demais."""
    validas = [p for p in desafio.pontuacoes if (p.valor or "").strip()]
    if not validas:
        return
    grupos = por_categoria(validas)
    separado = any(sexo for sexo, _ in grupos)
    url = "/?tela=desafio"
    tag = f"ranking-{desafio.id}"
    participantes = set()
    podios = []

    for sexo, pontuacoes in grupos:
        ranking = ordenar(pontuacoes, desafio.menor_melhor)
        total = len(ranking)
        onde = f" no {RANKING[sexo].lower()}" if sexo else ""
        for pos, p in enumerate(ranking, start=1):
            if not p.aluno_id:
                continue                               # visitante sem cadastro: não tem celular inscrito
            participantes.add(p.aluno_id)
            if pos == 1:
                titulo = f"{desafio.nome}: você venceu{onde}!"
            else:
                titulo = f"{desafio.nome}: você ficou em {pos}º{onde}"
            quantos = "1 participante" if total == 1 else f"{total} participantes"
            corpo = f"Seu resultado: {p.valor} · {quantos}. Toque para ver o ranking."
            enviar(db, titulo, corpo, tag=tag, url=url, para={p.aluno_id})
        podio = " · ".join(f"{i}º {_primeiro_nome(p.aluno_nome)} ({p.valor})" for i, p in enumerate(ranking[:3], start=1))
        nome_grupo = RANKING.get(sexo, "Sem categoria")
        podios.append(f"{nome_grupo}: {podio}" if separado else podio)

    enviar(db, f"Ranking: {desafio.nome}", "\n".join(podios), tag=tag, url=url, exceto=participantes)
