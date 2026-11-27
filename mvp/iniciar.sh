#!/usr/bin/env bash
# Compila la PWA y levanta la API (que también sirve la PWA) en un solo dominio.
# Uso: ./iniciar.sh [--reset]   (--reset vuelve al escenario de demostración)
set -euo pipefail
cd "$(dirname "$0")"
PUERTO="${PUERTO:-8040}"
(cd frontend && npm install --silent && npm run build)
cd backend
uv sync --quiet
if [[ "${1:-}" == "--reset" ]]; then uv run python -m app.seed --reset; fi
echo "LeadAxiom en http://localhost:${PUERTO}  (modo satélite: ${LEADAXIOM_SATELITE:-simulado})"
exec uv run uvicorn app.main:app --host "${HOST:-127.0.0.1}" --port "$PUERTO"
