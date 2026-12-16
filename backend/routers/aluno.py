import datetime
import os
import secrets
import shutil

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from convite import confere as confere_convite
import admin_auth
import fotos
from tempo import hoje as hoje_academia
from nomes import aluno_por_id, achar_aluno, chave_nome, limpar_nome
import backup
from auth import bearer, create_token, require_admin, require_any, trocar_chave_logins
from routers.push import trocar_chaves_push
from convite import gerar_codigo as gerar_convite
from database import get_db
from models import AcademiaStatus, Aluno, AppConfig, Aviso, Bloco, Confirmacao, Desafio, Linha, Pontuacao, Presenca, PushSubscription, Reacao, Treino
from schemas import SexoIn, LancamentoIn, SenhaIn, AdminLoginIn, AlunoIn, ApelidoIn, CredenciaisIn, Token, PerfilOut, PerfilIn

router = APIRouter()


def _token_admin(db: Session) -> Token:
    return Token(
        access_token=create_token({"sub": "admin", "role": "admin", "v": admin_auth.versao_sessao(db)}),
        role="admin",
    )


@router.post("/admin/login", response_model=Token)
def admin_login(body: AdminLoginIn, request: Request, db: Session = Depends(get_db)):
    ip = admin_auth.ip_do_request(request)
    espera = admin_auth.bloqueado_por(ip)
    if espera:
        raise HTTPException(429, f"Muitas tentativas erradas. Tente de novo em {-(-espera // 60)} min.")

    usuario, hash_ = admin_auth.credenciais(db)
    ok_usuario = secrets.compare_digest(body.username.strip(), usuario or "")
    ok_senha = admin_auth.confere_senha(body.password, hash_ or "")   # confere sempre (mesmo tempo)
    if not (ok_usuario and ok_senha):
        admin_auth.registrar_falha(ip)
        raise HTTPException(401, "Credenciais inválidas")
    admin_auth.limpar_falhas(ip)
    return _token_admin(db)


@router.get("/admin/seguranca")
def seguranca(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: estado de segurança mostrado em Ajustes/Painel."""
    usuario, _h = admin_auth.credenciais(db)
    return {"usuario": usuario, "senha_padrao": admin_auth.senha_padrao(db), "senha_min": admin_auth.SENHA_MIN}


@router.put("/admin/credenciais", response_model=Token)
def alterar_credenciais(body: CredenciaisIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Troca usuário e senha. Exige a senha atual e derruba o admin nos outros aparelhos."""
    _u, hash_ = admin_auth.credenciais(db)
    if not admin_auth.confere_senha(body.senha_atual, hash_ or ""):
        raise HTTPException(403, "Senha atual incorreta")
    usuario = body.username.strip()
    if not usuario:
        raise HTTPException(400, "Usuário não pode ser vazio")
    if len(body.password) < admin_auth.SENHA_MIN:
        raise HTTPException(400, f"A senha precisa ter pelo menos {admin_auth.SENHA_MIN} caracteres")
    admin_auth.trocar(db, usuario, body.password)
    # devolve um login novo para este aparelho continuar logado
    return _token_admin(db)


ALUNO_TOKEN_DIAS = 90       # renovado a cada abertura do app (/aluno/renovar)
CODIGO_VALIDADE_MIN = 15
CODIGO_MAX_TENTATIVAS = 5


def _token_aluno(aluno: Aluno) -> Token:
    return Token(
        access_token=create_token(
            {"sub": str(aluno.id), "role": "aluno", "nome": aluno.nome},
            days=ALUNO_TOKEN_DIAS,
        ),
        role="aluno",
        nome=aluno.nome,
        aluno_id=aluno.id,
        sexo=aluno.sexo,
    )


def _gerar_codigo(aluno: Aluno, db: Session) -> dict:
    aluno.codigo_acesso = f"{secrets.randbelow(10**6):06d}"
    aluno.codigo_expira = datetime.datetime.utcnow() + datetime.timedelta(minutes=CODIGO_VALIDADE_MIN)
    aluno.codigo_tentativas = 0
    db.commit()
    return {"codigo": aluno.codigo_acesso, "validade_min": CODIGO_VALIDADE_MIN}


def _codigo_confere(aluno: Aluno, codigo: str, db: Session) -> bool:
    """Valida o código de acesso (uso único, expira, máx. de tentativas)."""
    if not aluno.codigo_acesso or not aluno.codigo_expira:
        return False
    if aluno.codigo_expira < datetime.datetime.utcnow():
        aluno.codigo_acesso = None
        db.commit()
        return False
    if secrets.compare_digest(codigo.strip(), aluno.codigo_acesso):
        aluno.codigo_acesso = None
        aluno.codigo_expira = None
        aluno.codigo_tentativas = 0
        db.commit()
        return True
    aluno.codigo_tentativas = (aluno.codigo_tentativas or 0) + 1
    if aluno.codigo_tentativas >= CODIGO_MAX_TENTATIVAS:
        aluno.codigo_acesso = None  # invalida: precisa gerar outro
    db.commit()
    return False


@router.post("/aluno/cadastro", response_model=Token)
def cadastrar_aluno(body: AlunoIn, db: Session = Depends(get_db)):
    """Cadastro ou entrada do aluno.

    - Nome novo → cria e o celular fica dono do nome.
    - Nome existente ainda não reivindicado (alunos de antes desta regra) →
      este celular reivindica.
    - Nome já reivindicado → exige código de acesso (409 se não vier).
    """
    cfg = db.query(AppConfig).filter(AppConfig.key == "invite_code").first()
    if cfg and not confere_convite(body.invite_code, cfg.value):
        raise HTTPException(403, "Código de convite inválido. Escaneie o QR code da academia.")

    nome = limpar_nome(body.nome)
    if len(nome) < 2 or not chave_nome(nome):
        raise HTTPException(400, "Nome muito curto")

    # "ana silva" e "Ána Silva" são o mesmo cadastro que "Ana Silva"
    aluno = achar_aluno(db, body.nome)
    if not aluno:
        aluno = Aluno(nome=nome, nome_chave=chave_nome(nome), pin_hash=None, reivindicado=True,
                      sexo=body.sexo)
        db.add(aluno)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if achar_aluno(db, nome):
                raise HTTPException(409, "Esse nome já está cadastrado. Digite o código de acesso.")
            raise
        db.refresh(aluno)
        return _token_aluno(aluno)

    if not aluno.reivindicado:
        aluno.reivindicado = True
        aluno.sexo = aluno.sexo or body.sexo
        db.commit()
        return _token_aluno(aluno)

    if not body.codigo:
        raise HTTPException(409, "Esse nome já está cadastrado. Digite o código de acesso.")
    if not _codigo_confere(aluno, body.codigo, db):
        raise HTTPException(403, "Código de acesso inválido ou expirado.")
    if body.sexo and not aluno.sexo:
        aluno.sexo = body.sexo
        db.commit()
    return _token_aluno(aluno)


def _aluno_do_token(user: dict, db: Session) -> Aluno:
    if user.get("role") != "aluno":
        raise HTTPException(403, "Apenas alunos")
    aluno = db.get(Aluno, int(user["sub"]))
    if not aluno:
        raise HTTPException(401, "Aluno não encontrado")
    return aluno


@router.get("/aluno/frequencia")
def frequencia(db: Session = Depends(get_db), user=Depends(require_any)):
    """Frequência do aluno pela presença real (marcada no Modo Aula), não por abrir o app.

    treinos_seguidos: treinos publicados em sequência, do mais recente para trás,
    em que o aluno esteve presente. O treino de hoje ainda sem presença não quebra
    a sequência (a aula pode não ter acontecido ainda).
    """
    aluno = _aluno_do_token(user, db)
    hoje = hoje_academia()
    presentes = {d for (d,) in db.query(Treino.data)
                 .join(Presenca, Presenca.treino_id == Treino.id)
                 .filter(Presenca.aluno_id == aluno.id, Treino.publicado.is_(True), Treino.data <= hoje).all()}
    publicados = [d for (d,) in db.query(Treino.data)
                  .filter(Treino.publicado == True, Treino.data <= hoje)  # noqa: E712
                  .order_by(Treino.data.desc()).all()]
    seguidos = 0
    for i, d in enumerate(publicados):
        if d in presentes:
            seguidos += 1
        elif i == 0 and d == hoje:
            continue
        else:
            break
    return {
        "mes": sum(1 for d in presentes if (d.year, d.month) == (hoje.year, hoje.month)),
        "ano": sum(1 for d in presentes if d.year == hoje.year),
        "total": len(presentes),
        "treinos_seguidos": seguidos,
    }


@router.post("/aluno/renovar", response_model=Token)
def renovar_token(db: Session = Depends(get_db), user=Depends(require_any)):
    """Troca um token válido por um novo (validade deslizante)."""
    return _token_aluno(_aluno_do_token(user, db))


@router.post("/aluno/codigo")
def gerar_codigo_aluno(db: Session = Depends(get_db), user=Depends(require_any)):
    """Aluno gera um código para entrar com a própria conta em outro celular."""
    return _gerar_codigo(_aluno_do_token(user, db), db)


@router.post("/admin/alunos/id/{aluno_id}/codigo")
def codigo_por_id(aluno_id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return _gerar_codigo(aluno_por_id(db, aluno_id), db)


@router.post("/admin/alunos/{nome}/codigo")
def gerar_codigo_admin(nome: str, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin gera um código de acesso para um aluno (ex.: trocou de celular)."""
    aluno = achar_aluno(db, nome)
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    return _gerar_codigo(aluno, db)


@router.get("/aluno/perfil", response_model=PerfilOut)
def get_perfil(db: Session = Depends(get_db), user=Depends(require_any)):
    if user.get("role") != "aluno":
        raise HTTPException(403, "Apenas alunos têm perfil")
    aluno = db.get(Aluno, int(user["sub"]))
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    return aluno


@router.patch("/aluno/perfil")
def update_perfil(body: PerfilIn, db: Session = Depends(get_db), user=Depends(require_any)):
    if user.get("role") != "aluno":
        raise HTTPException(403, "Apenas alunos têm perfil")
    aluno = db.get(Aluno, int(user["sub"]))
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    if body.sexo and body.sexo != aluno.sexo:
        # O aluno escolhe uma vez; trocar depois mexeria no ranking já disputado.
        if aluno.sexo:
            raise HTTPException(403, "Para corrigir a categoria, fale com o instrutor.")
        aluno.sexo = body.sexo
    if body.apelido is not None:
        aluno.apelido = body.apelido.strip() or None
    if body.foto is not None:
        nova = fotos.salvar(body.foto)          # data URL → arquivo; devolve o endereço
        if nova != aluno.foto:
            fotos.apagar(aluno.foto)
        aluno.foto = nova
    db.commit()
    return {"ok": True, "foto": aluno.foto, "sexo": aluno.sexo}


@router.get("/alunos")
def listar_alunos(page: int = 1, q: str = "", db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: lista paginada de todos os alunos, com busca por nome ou apelido."""
    per_page = 20
    consulta = db.query(Aluno)
    if q.strip():
        termo = f"%{q.strip()}%"
        consulta = consulta.filter(Aluno.nome.ilike(termo) | Aluno.apelido.ilike(termo))
    total = consulta.count()
    alunos = (
        consulta
        .order_by(Aluno.nome)
        .offset((max(page, 1) - 1) * per_page)
        .limit(per_page)
        .all()
    )
    return {
        "alunos": [{
            "aluno_id": a.id,
            "nome": a.nome,
            "apelido": a.apelido,
            "sexo": a.sexo,
            "criado_em": a.criado_em.strftime("%d/%m/%Y") if a.criado_em else None,
            "tem_celular": bool(a.reivindicado),   # já entrou por um celular (outro precisa de código)
        } for a in alunos],
        "total": total,
        "page": page,
        "pages": max(1, -(-total // per_page)),
    }


@router.put("/admin/alunos/{nome}/apelido")
def set_apelido_aluno(nome: str, body: ApelidoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: define ou remove o apelido de um aluno."""
    aluno = achar_aluno(db, nome)
    if not aluno:
        raise HTTPException(404, "Aluno não encontrado")
    return apelido_por_id(aluno.id, body, db)


@router.put("/admin/alunos/id/{aluno_id}/apelido")
def apelido_por_id(aluno_id: int, body: ApelidoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    aluno = aluno_por_id(db, aluno_id)
    aluno.apelido = body.apelido.strip() if body.apelido else None
    db.commit()
    return {"ok": True, "apelido": aluno.apelido}


@router.put("/admin/alunos/id/{aluno_id}/sexo")
def sexo_por_id(aluno_id: int, body: SexoIn, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: corrige a categoria (treino e ranking masculino/feminino) do aluno."""
    aluno = aluno_por_id(db, aluno_id)
    aluno.sexo = body.sexo
    db.commit()
    return {"ok": True, "sexo": aluno.sexo}


@router.post("/admin/reset")
def reset_dados(body: LancamentoIn, request: Request, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: apaga todos os dados gerados (treinos, alunos, presenças, push). Mantém config."""
    _confirmar_limpeza(db, request, body)
    backup.fazer_backup("antes-de-apagar")   # dá para voltar atrás
    for model in [Confirmacao, Presenca, PushSubscription, Pontuacao, Desafio, Reacao, Linha, Bloco, Treino, Aluno]:
        db.query(model).delete(synchronize_session=False)
    db.commit()
    return {"ok": True}


@router.post("/admin/seed")
def seed_alunos(db: Session = Depends(get_db), _=Depends(require_admin)):
    """Cria alunos fictícios para testes (idempotente)."""
    nomes = [
        "Ana Silva", "Bruno Costa", "Carla Santos", "Diego Mendes", "Eva Rodrigues",
        "Felipe Lima", "Gabriela Rocha", "Henrique Alves", "Isabela Ferreira", "João Pereira",
        "Karen Souza", "Lucas Oliveira", "Mariana Lima", "Nathan Costa", "Olivia Martins",
        "Pedro Alves", "Quinta Carvalho", "Rafael Gomes", "Sabrina Nunes", "Thiago Barbosa",
        "Ursula Freitas", "Victor Ribeiro", "Wanda Campos", "Xavier Moreira", "Yasmin Teixeira",
        "Zara Cunha", "André Lopes", "Beatriz Dias", "Carlos Faria", "Daniela Pinto",
        "Eduardo Melo", "Fernanda Araújo", "Gustavo Cardoso", "Helena Correia", "Igor Nascimento",
        "Julia Ramos", "Kevin Monteiro", "Laura Azevedo", "Marcos Vieira", "Natalia Borges",
        "Oscar Tavares", "Patricia Moraes", "Quirino Macedo", "Renata Sousa", "Samuel Batista",
        "Tatiana Duarte", "Ulisses Castro", "Vanessa Cruz", "William Fernandes", "Ximena Torres",
        "Yago Cavalcante", "Zelia Andrade", "Alessandro Braga", "Bianca Pacheco", "Claudio Nogueira",
        "Debora Queiroz", "Emerson Rodrigues", "Flavia Siqueira", "Gilberto Medeiros", "Hanna Vasconcelos",
        "Ivan Fonseca", "Joice Leite", "Kelvin Marques", "Luana Pires", "Mauricio Rezende",
        "Nara Serrano", "Otto Lacerda", "Paula Guimarães", "Roberto Coutinho", "Simone Amorim",
        "Tiago Valente", "Uriana Leal", "Vitor Bahia", "Walkiria Rios", "Xena Lobato",
        "Yuri Pedrosa", "Zenaide Falcão", "Arthur Paiva", "Bruna Sampaio", "Caio Esteves",
        "Diana Gouveia", "Elias Machado", "Fatima Coelho", "Geraldo Bezerra", "Heloisa Vargas",
        "Italo Campelo", "Juliana Abreu", "Kaio Fontes", "Leticia Mesquita", "Murilo Assis",
        "Nina Drummond", "Orlando Pessoa", "Priscila Luz", "Renan Sena", "Soraya Matos",
        "Tadeu Evangelista", "Vera Santana", "Wendel Bastos", "Yana Figueiredo", "Zico Amaral",
        "Alex Brito", "Claudia Viana", "Davi Chaves", "Elaine Cordeiro", "Fabricio Augusto",
    ]
    criados = []
    for nome in nomes:
        if not achar_aluno(db, nome):
            db.add(Aluno(nome=nome, nome_chave=chave_nome(nome), pin_hash=None))
            criados.append(nome)
    db.commit()
    return {"criados": len(criados), "nomes": criados}


@router.get("/admin/backups")
def listar_backups(_=Depends(require_admin)):
    """Admin: cópias automáticas guardadas no servidor (mais nova primeiro)."""
    return {"backups": backup.listar(), "manter": backup.MANTER}


def _confirmar_limpeza(db, request, body):
    admin_auth.exigir_senha(db, request, body.senha)
    if body.confirmacao.strip() != "LIBERAR":
        raise HTTPException(400, 'Digite LIBERAR para confirmar')


@router.post("/admin/preparar-lancamento")
def preparar_lancamento(body: LancamentoIn, request: Request, db: Session = Depends(get_db),
                        credenciais=Depends(bearer), _=Depends(require_admin)):
    """Salva o estado anterior e renova os acessos junto com a limpeza."""
    _confirmar_limpeza(db, request, body)
    # Serializa envios simultâneos. Uma segunda solicitação com o mesmo
    # login já não será válida depois que a primeira terminar.
    db.execute(text("BEGIN IMMEDIATE"))
    require_admin(credenciais)
    copia = backup.fazer_backup("antes-do-lancamento")
    arquivos = backup.copiar_fotos_lancamento(copia)
    apagados = {
        "alunos": db.query(Aluno).count(),
        "treinos": db.query(Treino).count(),
        "avisos": db.query(Aviso).count(),
        "pontuacoes": db.query(Pontuacao).count(),
        "presencas": db.query(Presenca).count(),
        "celulares_inscritos": db.query(PushSubscription).count(),
    }
    tabelas = [Confirmacao, Presenca, PushSubscription, Pontuacao, Desafio, Reacao, Linha, Bloco, Treino, Aviso, Aluno]
    for model in tabelas:
        db.query(model).delete(synchronize_session=False)

    status = db.get(AcademiaStatus, 1)
    if status:
        status.ativo, status.status = False, "fechado"

    convite = gerar_convite()
    cfg = db.query(AppConfig).filter(AppConfig.key == "invite_code").first()
    if cfg:
        while confere_convite(convite, cfg.value):
            convite = gerar_convite()
        cfg.value = convite
    else:
        db.add(AppConfig(key="invite_code", value=convite))
    trocar_chaves_push(db)
    trocar_chave_logins(db)
    db.commit()

    for nome in arquivos:
        fotos.apagar(fotos.PREFIXO_URL + nome)
    pendentes = sum(bool(fotos.caminho(nome)) for nome in arquivos)
    return {"ok": True, "backup": os.path.basename(copia), "apagados": apagados,
            "convite": convite, "chave_logins_trocada": True, "fotos_pendentes": pendentes}


@router.post("/admin/backup/baixar")
def baixar_backup(body: SenhaIn, request: Request, db: Session = Depends(get_db), _=Depends(require_admin)):
    """Admin: .zip com uma cópia do banco agora e as fotos (guardar fora do Railway).

    Exige a senha do admin de novo: o arquivo tem todos os dados, e um celular
    desbloqueado com o admin aberto não basta para levá-los.
    """
    admin_auth.exigir_senha(db, request, body.senha)
    caminho = backup.pacote_download()
    return FileResponse(caminho, media_type="application/zip", filename=os.path.basename(caminho),
                        background=BackgroundTask(shutil.rmtree, os.path.dirname(caminho), True))
