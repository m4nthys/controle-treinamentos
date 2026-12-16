# Imagem da API (a que vai para o ECS Fargate).
FROM ghcr.io/astral-sh/uv:python3.14-trixie-slim AS dependencies
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

FROM python:3.14-slim-trixie
WORKDIR /app
# /data só é usado quando UPLOADS_DIR aponta para lá (docker compose). Na AWS os arquivos vão para o S3.
RUN useradd --uid 10001 --no-create-home app && install -d -o app /data
COPY --from=dependencies /app/.venv .venv
COPY app app
COPY migrations migrations
COPY start.sh ./
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER app
EXPOSE 8000
HEALTHCHECK --interval=10s --start-period=30s \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"]
CMD ["sh", "start.sh"]
