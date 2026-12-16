"""Os testes rodam em um PostgreSQL de verdade: o de TEST_DATABASE_URL (CI) ou um temporário.

ATENÇÃO: o banco de TEST_DATABASE_URL é apagado.
"""

import os
import tempfile
from pathlib import Path

import pytest

TMP = Path(tempfile.mkdtemp(prefix="treinamentos-testes-"))
if url := os.environ.get("TEST_DATABASE_URL"):
    server = None
else:
    import pixeltable_pgserver

    server = pixeltable_pgserver.get_server(TMP / "pg", cleanup_mode="delete")
    url = server.get_uri()
for name in ("DB_HOST", "S3_BUCKET", "CORS_ORIGINS"):
    os.environ.pop(name, None)
os.environ |= {"DATABASE_URL": url, "UPLOADS_DIR": str(TMP / "uploads"), "COOKIE_SECURE": "false"}

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.cli import migrate  # noqa: E402
from app.database import get_engine, new_session  # noqa: E402
from app.main import create_app  # noqa: E402
from app.sample_data import SAMPLE_PASSWORD, load_sample  # noqa: E402
from app.storage import get_storage  # noqa: E402

PDF = ("certificado.pdf", b"%PDF-1.4 teste", "application/pdf")


@pytest.fixture(scope="session")
def schema():
    with get_engine().begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    migrate()


@pytest.fixture
def empty_db(schema):
    """Base só com o que a migração cria. Cada teste começa do zero."""
    with new_session() as db:
        db.execute(text("TRUNCATE trainings, sessions, login_attempts, users RESTART IDENTITY CASCADE"))
        db.execute(text("DELETE FROM settings WHERE key = 'sample'"))
        db.execute(text("UPDATE settings SET value = '100' WHERE key = 'annual_goal'"))
        db.execute(text("UPDATE categories SET min_hours = 10, max_hours = 80 WHERE id = 1"))
        db.commit()
        yield db


@pytest.fixture
def db(empty_db):
    load_sample(empty_db, get_storage())
    return empty_db


@pytest.fixture
def app(schema):
    return create_app()


@pytest.fixture
def anonymous(app, db):
    with TestClient(app) as client:
        yield client


@pytest.fixture
def login(app, db):
    """login('ana.souza') devolve um navegador já autenticado."""

    def enter(user: str, password: str = SAMPLE_PASSWORD) -> TestClient:
        client = TestClient(app)
        response = client.post("/api/auth/login", json={"email": f"{user}@marlabs.com", "password": password})
        assert response.status_code == 200, response.text
        return client

    return enter


@pytest.fixture
def employee(login):
    return login("ana.souza")


@pytest.fixture
def manager(login):
    return login("carla.mendes")


@pytest.fixture
def admin(login):
    return login("admin")
