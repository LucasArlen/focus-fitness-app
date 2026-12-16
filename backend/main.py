from contextlib import asynccontextmanager
import datetime
import os

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from database import Base, engine, SessionLocal
from routers import academia, aluno, aviso, banco, desafio, invite, presenca, push, ranking, reacao, treino

Base.metadata.create_all(bind=engine)

# ─── Migrações automáticas (adiciona colunas novas sem apagar dados) ──────────

def _auto_migrate():
    from sqlalchemy import text
    with engine.connect() as conn:
        # alunos
        cols_alunos = [row[1] for row in conn.execute(text("PRAGMA table_info(alunos)")).fetchall()]
        if "apelido" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN apelido TEXT"))
        if "foto" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN foto TEXT"))
        # Alunos existentes começam não reivindicados: o próximo acesso de cada
        # um (normalmente do próprio celular, com re-login automático) reivindica.
        if "reivindicado" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN reivindicado BOOLEAN DEFAULT 0"))
        if "codigo_acesso" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN codigo_acesso TEXT"))
        if "codigo_expira" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN codigo_expira DATETIME"))
        if "codigo_tentativas" not in cols_alunos:
            conn.execute(text("ALTER TABLE alunos ADD COLUMN codigo_tentativas INTEGER DEFAULT 0"))
        # linhas
        # desafios: opção "menor vence" (tempo)
        cols_desafios = [row[1] for row in conn.execute(text("PRAGMA table_info(desafios)")).fetchall()]
        if "menor_melhor" not in cols_desafios:
            conn.execute(text("ALTER TABLE desafios ADD COLUMN menor_melhor BOOLEAN DEFAULT 0"))
        # status da academia: quando foi informado (status velho sai do ar sozinho)
        cols_status = [row[1] for row in conn.execute(text("PRAGMA table_info(academia_status)")).fetchall()]
        if "atualizado_em" not in cols_status:
            conn.execute(text("ALTER TABLE academia_status ADD COLUMN atualizado_em DATETIME"))
        # treino, desafio e ranking separados para homens e mulheres
        for tabela, coluna in (("alunos", "sexo"), ("blocos", "publico"), ("desafios", "carga_m"),
                               ("desafios", "carga_f"), ("pontuacoes", "sexo_visitante")):
            cols = [row[1] for row in conn.execute(text(f"PRAGMA table_info({tabela})")).fetchall()]
            if coluna not in cols:
                conn.execute(text(f"ALTER TABLE {tabela} ADD COLUMN {coluna} TEXT"))
        # push: de qual aluno é cada celular inscrito (notificação pessoal)
        cols_push = [row[1] for row in conn.execute(text("PRAGMA table_info(push_subscriptions)")).fetchall()]
        if cols_push and "aluno_id" not in cols_push:
            conn.execute(text("ALTER TABLE push_subscriptions ADD COLUMN aluno_id INTEGER"))
        cols_linhas = [row[1] for row in conn.execute(text("PRAGMA table_info(linhas)")).fetchall()]
        if "video_url" not in cols_linhas:
            conn.execute(text("ALTER TABLE linhas ADD COLUMN video_url TEXT"))
        # reacoes: migra de bloco_id → linha_id
        cols_reacoes = [row[1] for row in conn.execute(text("PRAGMA table_info(reacoes)")).fetchall()]
        if "linha_id" not in cols_reacoes:
            conn.execute(text("ALTER TABLE reacoes ADD COLUMN linha_id INTEGER"))
        conn.commit()

_auto_migrate()

from migracoes import migrar_aluno_id  # noqa: E402
import backup  # noqa: E402
migrar_aluno_id(engine, backup.fazer_backup)

import fotos  # noqa: E402
fotos.migrar_base64(engine)   # fotos antigas em base64 → arquivos

def _ensure_invite_code():
    """Gera código de convite na primeira vez que o servidor sobe."""
    db = SessionLocal()
    try:
        from models import AppConfig
        if not db.query(AppConfig).filter(AppConfig.key == "invite_code").first():
            from convite import gerar_codigo
            db.add(AppConfig(key="invite_code", value=gerar_codigo()))
            db.commit()
    finally:
        db.close()


_ensure_invite_code()


def _preparar_admin():
    """Senha do admin só com hash (converte a antiga em texto puro)."""
    import admin_auth
    db = SessionLocal()
    try:
        admin_auth.preparar_credenciais(db)
    finally:
        db.close()


_preparar_admin()

if os.getenv("BACKUP_AUTOMATICO", "1") != "0":   # os testes desligam
    backup.iniciar_agendador()

# ──────────────────────────────────────────────────────────────────────────────

@asynccontextmanager
async def _ciclo_de_vida(_app):
    yield
    push.esperar_envios(timeout=8)   # num deploy, termina as notificações que já estavam saindo


app = FastAPI(title="Quadro API", lifespan=_ciclo_de_vida)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")
api.include_router(academia.router)
api.include_router(treino.router)
api.include_router(desafio.router)
api.include_router(aluno.router)
api.include_router(reacao.router)
api.include_router(banco.router)
api.include_router(ranking.router)
api.include_router(presenca.router)
api.include_router(push.router)
api.include_router(invite.router)
api.include_router(aviso.router)


@api.get("/fotos/{nome}", include_in_schema=False)
def servir_foto(nome: str):
    """Fotos de perfil e de avisos. O nome é único por envio: pode ficar em cache para sempre."""
    caminho = fotos.caminho(nome)
    if not caminho:
        raise HTTPException(404, "Foto não encontrada")
    return FileResponse(caminho, headers={"Cache-Control": "public, max-age=31536000, immutable"})


app.include_router(api)

STATIC = os.getenv("STATIC_DIR", "static")
if os.path.exists(STATIC):
    STATIC_DIR = os.path.realpath(STATIC)

    # Cache: index.html, sw.js e manifest.json sempre revalidam, para os apps
    # instalados pegarem a versão nova logo após o deploy. Os arquivos de
    # /assets têm hash no nome (mudam a cada build) e podem ficar em cache de vez.
    SEM_CACHE = {"Cache-Control": "no-cache"}
    IMUTAVEL  = "public, max-age=31536000, immutable"
    UM_DIA    = {"Cache-Control": "public, max-age=86400"}

    class AssetsComCache(StaticFiles):
        async def get_response(self, path, scope):
            resp = await super().get_response(path, scope)
            if resp.status_code == 200:
                resp.headers["Cache-Control"] = IMUTAVEL
            return resp

    app.mount("/assets", AssetsComCache(directory=f"{STATIC}/assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        # Só entrega arquivos de dentro de static/: sem isso, "/../" na URL
        # alcançava o banco (/data/quadro.db) e o código do backend.
        alvo = os.path.realpath(os.path.join(STATIC_DIR, full_path))
        if full_path and alvo.startswith(STATIC_DIR + os.sep) and os.path.isfile(alvo):
            nome = os.path.basename(alvo)
            return FileResponse(alvo, headers=SEM_CACHE if nome in ("sw.js", "manifest.json", "index.html") else UM_DIA)
        return FileResponse(os.path.join(STATIC_DIR, "index.html"), headers=SEM_CACHE)
