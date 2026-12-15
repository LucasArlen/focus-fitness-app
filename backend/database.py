from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

import os

# Em produção o Railway monta um volume em /data — dados persistem entre deploys.
# Em desenvolvimento usa o diretório local normalmente.
# QUADRO_DB_DIR permite apontar outro diretório (os testes usam uma pasta temporária)
_DB_DIR = os.getenv("QUADRO_DB_DIR") or ("/data" if os.path.isdir("/data") else ".")
os.makedirs(_DB_DIR, exist_ok=True)
DB_DIR  = os.path.realpath(_DB_DIR)
DB_PATH = os.path.join(DB_DIR, "quadro.db")

engine = create_engine(
    f"sqlite:///{DB_PATH}",
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
