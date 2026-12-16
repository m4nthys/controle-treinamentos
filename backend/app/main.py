"""API do Controle de Treinamentos. Suba com: uvicorn app.main:create_app --factory"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .api import auth, categories, progress, trainings, users
from .config import get_settings
from .deps import Db
from .storage import MAX_FILE, get_storage

MAX_BODY = MAX_FILE + 2 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_storage()  # falha logo ao subir se o armazenamento não estiver configurado
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Controle de Treinamentos",
        lifespan=lifespan,
        docs_url="/api/docs" if settings.api_docs else None,
        openapi_url="/api/openapi.json" if settings.api_docs else None,
        redoc_url=None,
    )

    @app.middleware("http")
    async def limits_and_headers(request: Request, call_next):
        size = request.headers.get("content-length", "")
        if size.isdigit() and int(size) > MAX_BODY:
            return JSONResponse({"detail": "Arquivo muito grande (máx. 10 MB)."}, 413)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    if settings.cors_origin_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origin_list,
            allow_credentials=True,
            allow_methods=["GET", "POST", "PUT", "DELETE"],
            allow_headers=["Content-Type"],
        )

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, error: RequestValidationError):
        fields = ", ".join(sorted({str(e["loc"][-1]) for e in error.errors()}))
        return JSONResponse({"detail": f"Dados inválidos: {fields}."}, 422)

    @app.exception_handler(Exception)
    async def unexpected(request: Request, error: Exception):
        # o erro completo vai para o log do servidor (uvicorn)
        return JSONResponse({"detail": "Erro interno. Tente novamente em instantes."}, 500)

    @app.get("/api/health", tags=["Saúde"])
    def health():
        """A API está de pé. É a verificação do load balancer: não depende do banco."""
        return {"ok": True}

    @app.get("/api/health/ready", tags=["Saúde"])
    def ready(db: Db):
        """A API está de pé e alcança o banco."""
        db.execute(text("SELECT 1"))
        return {"ok": True}

    for module in (auth, users, categories, trainings, progress):
        app.include_router(module.router, prefix="/api")
    return app
