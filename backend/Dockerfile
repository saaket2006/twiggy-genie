# Production multi-stage Dockerfile for Twiggy Genie Backend (FastAPI + /mcp)
# Build context: repository root (.)
#   docker build -f backend/Dockerfile -t twiggy-genie-backend .

FROM python:3.11-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build

# Install build essentials only in builder stage (kept out of final runtime image)
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt

RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --upgrade pip \
    && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt


FROM python:3.11-slim AS runtime

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/backend:/app \
    APP_HOME=/app

# Create a dedicated non-root user and group
RUN groupadd --system --gid 1001 twiggy \
    && useradd --system --uid 1001 --gid twiggy --home-dir /app --shell /usr/sbin/nologin twiggy

WORKDIR /app

# Copy pre-installed virtual environment from builder
COPY --from=builder /opt/venv /opt/venv

# Copy application code, migrations, seed script, and read-only dataset
COPY --chown=twiggy:twiggy backend /app/backend
COPY --chown=twiggy:twiggy scripts/seed_db.py /app/scripts/seed_db.py
COPY --chown=twiggy:twiggy twiggy_genie_dataset /app/twiggy_genie_dataset

# Ensure entrypoint is executable and normalized for LF line endings
RUN sed -i 's/\r$//' /app/backend/entrypoint.sh \
    && chmod 755 /app/backend/entrypoint.sh

USER twiggy

WORKDIR /app/backend

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/ready', timeout=3)" || exit 1

ENTRYPOINT ["/app/backend/entrypoint.sh"]
