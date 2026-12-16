"""Configuração por variáveis de ambiente (ver .env.example na raiz do projeto)."""

from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore", env_ignore_empty=True)

    # Banco: a URL completa, ou as partes (prático com o segredo do RDS no Secrets Manager).
    database_url: str | None = None
    db_host: str | None = None
    db_port: int = 5432
    db_name: str = "treinamentos"
    db_user: str | None = None
    db_password: str | None = None
    db_pool_size: int = 5

    # Certificados: informe UM dos dois. O disco do Fargate é temporário, então na AWS use o bucket.
    s3_bucket: str | None = None
    s3_prefix: str = "certificados/"
    uploads_dir: Path | None = None

    # Só é preciso quando o frontend está em outro domínio (ex.: app.empresa.com e api.empresa.com).
    cors_origins: str = ""
    # Cookie de sessão só por HTTPS. Desligue apenas em desenvolvimento.
    cookie_secure: bool = True
    session_hours: int = 12
    # Documentação interativa em /api/docs.
    api_docs: bool = False
    # Define a virada do ano e a data de envio.
    timezone: str = "America/Sao_Paulo"

    @model_validator(mode="after")
    def _check(self):
        if not self.database_url and not (self.db_host and self.db_user):
            raise ValueError("Configure DATABASE_URL, ou DB_HOST, DB_USER e DB_PASSWORD.")
        return self

    @property
    def sqlalchemy_url(self) -> URL:
        if self.database_url:
            return make_url(self.database_url).set(drivername="postgresql+psycopg")
        return URL.create(
            "postgresql+psycopg", self.db_user, self.db_password, self.db_host, self.db_port, self.db_name
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)


@lru_cache
def get_settings() -> Settings:
    return Settings()
