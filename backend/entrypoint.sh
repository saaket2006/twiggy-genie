#!/usr/bin/env sh
set -eu

cd /app/backend

echo "[entrypoint] Running database migrations (alembic upgrade head)..."
alembic upgrade head

if [ "${SEED_ON_STARTUP:-false}" = "true" ]; then
    echo "[entrypoint] SEED_ON_STARTUP=true -> seeding catalog dataset..."
    python /app/scripts/seed_db.py
fi

echo "[entrypoint] Starting Uvicorn on 0.0.0.0:8000..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
