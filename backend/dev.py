"""Ambiente de desenvolvimento sem Docker: uv run dev.py

Sobe um PostgreSQL próprio (em .dev/), aplica as migrações, carrega os dados de exemplo na primeira vez
e inicia a API em http://localhost:8000 recarregando a cada alteração.
Para voltar aos dados originais: uv run dev.py --reset
"""

import os
import sys
from pathlib import Path

import pixeltable_pgserver
import uvicorn

HERE = Path(__file__).resolve().parent
DEV = HERE / ".dev"

if __name__ == "__main__":
    DEV.mkdir(exist_ok=True)
    server = pixeltable_pgserver.get_server(DEV / "postgres")
    os.environ |= {
        "DATABASE_URL": server.get_uri(),
        "UPLOADS_DIR": str(DEV / "uploads"),
        "COOKIE_SECURE": "false",
        "API_DOCS": "true",
    }
    from app.cli import migrate, sample_data

    migrate()
    sample_data(reset="--reset" in sys.argv)
    uvicorn.run(
        "app.main:create_app",
        factory=True,
        port=int(os.environ.get("PORT", 8000)),
        reload=True,
        reload_dirs=[str(HERE / "app")],
    )
