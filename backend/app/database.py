from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session

from .config import get_settings

# Travas do PostgreSQL (valem para todas as instâncias da API ao mesmo tempo).
LOCK_PEOPLE = 7001  # cadastro de funcionários: limite de gestores e importação
LOCK_TRAININGS_IMPORT = 7002  # importação de treinamentos: evita duplicar em envios simultâneos
LOCK_MIGRATIONS = 7003


@lru_cache
def get_engine() -> Engine:
    s = get_settings()
    return create_engine(s.sqlalchemy_url, pool_size=s.db_pool_size, max_overflow=5, pool_pre_ping=True)


def new_session() -> Session:
    return Session(get_engine(), expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with new_session() as db:
        yield db


def lock(db: Session, key: int) -> None:
    """Segura a trava até o fim da transação."""
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": key})
