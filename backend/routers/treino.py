import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import require_admin, require_any
from tempo import hoje as hoje_academia
from database import get_db
from models import Bloco, Desafio, ExercicioBanco, Linha, Presenca, Reacao, Treino
from schemas import TreinoIn, TreinoOut, TreinoResumoOut
from nomes import achar_aluno, chave_nome
from categorias import vale_para

router = APIRouter()


@router.get("/treino/historico", response_model=list[TreinoResumoOut])
def get_historico(limite: int = 30, aluno: str = "", db: Session = Depends(get_db)):
    cadastro = achar_aluno(db, aluno) if aluno else None
    return _historico(db, limite, cadastro, aluno)


@router.get("/aluno/historico", response_model=list[TreinoResumoOut])
def meu_historico(limite: int = 30, db: Session = Depends(get_db), user=Depends(require_any)):
    from routers.aluno import _aluno_do_token
    cadastro = _aluno_do_token(user, db)
    return _historico(db, limite, cadastro, cadastro.nome, ate=hoje_academia())   # sem os já publicados para depois


def _historico(db, limite, cadastro, aluno, ate=None):
    consulta = db.query(Treino).filter(Treino.publicado == True)
    if ate:
        consulta = consulta.filter(Treino.data <= ate)
    treinos = (
        consulta
        .order_by(Treino.data.desc())
        .limit(limite)
        .all()
    )
    chave = chave_nome(aluno)

    def eh_meu(p):
        if cadastro:
            return p.aluno_id == cadastro.id
        return p.aluno_id is None and chave_nome(p.aluno_nome) == chave

    result = []
    for t in treinos:
        blocos = [b for b in t.blocos if vale_para(b, cadastro.sexo if cadastro else None)]
        total_ex = sum(len(b.linhas) for b in blocos)
        meu_resultado = None
        presente = None
        if aluno:
            if t.desafio:
                pontuacao = next((p for p in t.desafio.pontuacoes if eh_meu(p)), None)
                if pontuacao:
                    meu_resultado = pontuacao.valor
            presente = bool(cadastro) and db.query(Presenca).filter(
                Presenca.treino_id == t.id, Presenca.aluno_id == cadastro.id
            ).first() is not None
        result.append(TreinoResumoOut(
            id=t.id,
            data=t.data,
            total_blocos=len(blocos),
            total_exercicios=total_ex,
            nomes_blocos=[b.nome for b in blocos],
            desafio_nome=t.desafio.nome if t.desafio else None,
            desafio_menor_melhor=bool(t.desafio and t.desafio.menor_melhor),
            separado=any(b.publico for b in t.blocos),
            meu_resultado=meu_resultado,
            presente=presente,
        ))
    return result


@router.get("/treino/semana")
def get_semana(db: Session = Depends(get_db), _=Depends(require_admin), data: str = None):
    if data:
        try:
            hoje = datetime.date.fromisoformat(data)
        except ValueError:
            hoje = hoje_academia()
    else:
        hoje = hoje_academia()
    segunda = hoje - datetime.timedelta(days=hoje.weekday())
    dias = [segunda + datetime.timedelta(days=i) for i in range(7)]
    treinos = db.query(Treino).filter(Treino.data.in_(dias)).all()
    mapa = {t.data: t for t in treinos}
    return [
        {
            "data": d.isoformat(),
            "tem_treino": d in mapa,
            "total_blocos": len(mapa[d].blocos) if d in mapa else 0,
            "eh_hoje": d == hoje,
        }
        for d in dias
    ]


@router.get("/treino/data/{data_str}", response_model=TreinoOut)
def get_treino_por_data(data_str: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    try:
        data = datetime.date.fromisoformat(data_str)
    except ValueError:
        raise HTTPException(400, "Data inválida")
    treino = db.query(Treino).filter(Treino.data == data).first()
    if not treino:
        raise HTTPException(404, "Sem treino nesta data")
    return treino


@router.get("/treino/ultimo", response_model=TreinoOut)
def get_treino_ultimo(db: Session = Depends(get_db)):
    """Sem treino hoje: o próximo já publicado (o mais perto) ou, se não houver, o último."""
    hoje = hoje_academia()
    publicados = db.query(Treino).filter(Treino.publicado.is_(True))
    treino = (
        publicados.filter(Treino.data >= hoje).order_by(Treino.data.asc()).first()
        or publicados.order_by(Treino.data.desc()).first()
    )
    if not treino:
        raise HTTPException(404, "Nenhum treino publicado")
    return treino


@router.get("/treino/hoje", response_model=TreinoOut)
def get_treino_hoje(db: Session = Depends(get_db)):
    treino = db.query(Treino).filter(Treino.data == hoje_academia()).first()
    if not treino:
        raise HTTPException(404, "Nenhum treino para hoje")
    return treino


@router.get("/treino/amanha", response_model=TreinoOut | None)
def get_treino_amanha(db: Session = Depends(get_db)):
    """Treino já publicado para amanhã, ou null (não é erro: é o caso mais comum)."""
    amanha = hoje_academia() + datetime.timedelta(days=1)
    return db.query(Treino).filter(Treino.data == amanha, Treino.publicado.is_(True)).first()


@router.get("/treino/{treino_id}", response_model=TreinoOut)
def get_treino(treino_id: int, db: Session = Depends(get_db)):
    treino = db.get(Treino, treino_id)
    if not treino:
        raise HTTPException(404, "Treino não encontrado")
    return treino


@router.post("/treino", response_model=TreinoOut)
def create_treino(body: TreinoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Cria ou atualiza o treino do dia.

    Atualiza no lugar (em vez de apagar e recriar): editar o treino durante o
    dia não pode apagar as pontuações do desafio, a chamada nem as reações.
    Blocos e linhas são reaproveitados pela posição; se o exercício de uma
    linha mudou, as reações dela são descartadas.
    """
    hoje = hoje_academia()
    data_treino = body.data or hoje

    treino = db.query(Treino).filter(Treino.data == data_treino).first()
    novo = treino is None
    if novo:
        treino = Treino(data=data_treino, publicado=True)
        db.add(treino)
        db.flush()
    else:
        treino.publicado = True

    def _apagar_reacoes(linhas):
        ids = [l.id for l in linhas]
        if ids:
            db.query(Reacao).filter(Reacao.linha_id.in_(ids)).delete(synchronize_session=False)

    no_banco = {n for (n,) in db.query(ExercicioBanco.nome).all()}
    blocos_atuais = sorted(treino.blocos, key=lambda b: b.ordem or 0)

    for i, b in enumerate(body.blocos):
        if i < len(blocos_atuais):
            bloco = blocos_atuais[i]
            bloco.nome, bloco.ordem, bloco.sugestao = b.nome, i, b.sugestao
            bloco.publico = b.publico
        else:
            bloco = Bloco(treino_id=treino.id, nome=b.nome, ordem=i, sugestao=b.sugestao,
                          publico=b.publico)
            db.add(bloco)
            db.flush()

        linhas_atuais = sorted(bloco.linhas, key=lambda l: l.id)
        for j, l in enumerate(b.linhas):
            if j < len(linhas_atuais):
                linha = linhas_atuais[j]
                if linha.exercicio != l.exercicio:
                    _apagar_reacoes([linha])
                linha.exercicio, linha.serie = l.exercicio, l.serie
                linha.dropset, linha.video_url = l.dropset, l.video_url or None
            else:
                db.add(Linha(bloco_id=bloco.id, exercicio=l.exercicio, serie=l.serie,
                             dropset=l.dropset, video_url=l.video_url or None))
            # Banco de exercícios (o set evita duplicar quando o mesmo exercício aparece 2x)
            nome = l.exercicio.strip()
            if nome and nome not in no_banco:
                db.add(ExercicioBanco(nome=nome))
                no_banco.add(nome)

        sobras = linhas_atuais[len(b.linhas):]
        _apagar_reacoes(sobras)
        for linha in sobras:
            db.delete(linha)

    for bloco in blocos_atuais[len(body.blocos):]:
        _apagar_reacoes(bloco.linhas)
        db.delete(bloco)

    # Desafio: renomear mantém as pontuações; só some se o admin tirar o desafio
    carga_m = (body.desafio_carga_m or "").strip() or None
    carga_f = (body.desafio_carga_f or "").strip() or None
    if body.desafio_nome:
        if treino.desafio:
            treino.desafio.nome = body.desafio_nome
            treino.desafio.menor_melhor = body.desafio_menor_melhor
            treino.desafio.carga_m, treino.desafio.carga_f = carga_m, carga_f
        else:
            db.add(Desafio(treino_id=treino.id, nome=body.desafio_nome, fechado=False,
                           menor_melhor=body.desafio_menor_melhor, carga_m=carga_m, carga_f=carga_f))
    elif treino.desafio:
        db.delete(treino.desafio)

    db.commit()
    db.refresh(treino)

    # Push só na primeira publicação (não a cada edição) e só de hoje ou amanhã:
    # quem monta a semana inteira de uma vez não dispara uma notificação por dia
    if novo and data_treino in (hoje, hoje + datetime.timedelta(days=1)):
        import notificacoes
        notificacoes.treino_publicado(db, treino)

    return treino
