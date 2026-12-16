#!/bin/sh
# Atualiza as tabelas (com trava: várias instâncias podem subir juntas) e inicia a API.
set -e
python -m app.cli migrate
exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000
