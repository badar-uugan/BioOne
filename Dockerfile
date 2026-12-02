# BioOne backend (FastAPI + shared palm AI engine) for Railway.
# Build context is the repo root, because the backend imports ../ai-engine.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

# Runtime libs for torch/onnx/sklearn on slim images.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

# CPU-only torch (the default Linux wheel pulls CUDA and is several GB).
RUN pip install torch --index-url https://download.pytorch.org/whl/cpu

# Backend runtime deps (listed in backend/pyproject.toml, minus bioone-ai which is installed below).
RUN pip install "fastapi>=0.115" "uvicorn[standard]>=0.30" "sqlalchemy>=2.0" "psycopg[binary]>=3.2" \
    "alembic>=1.13" "pydantic-settings>=2.4" "argon2-cffi>=23.1" "itsdangerous>=2.2.0"

# Editable install keeps bioone_ai.paths.REPO_ROOT == /app, so checkpoints resolve to /app/ai-engine/checkpoints.
COPY ai-engine/pyproject.toml ai-engine/README.md /app/ai-engine/
COPY ai-engine/bioone_ai /app/ai-engine/bioone_ai
RUN pip install -e /app/ai-engine --no-deps && pip install "numpy>=2.0" "pillow>=10.0" "scikit-learn>=1.5" "joblib>=1.4" "onnxruntime>=1.18"

COPY backend/app /app/backend/app
COPY backend/alembic /app/backend/alembic
COPY backend/alembic.ini /app/backend/alembic.ini

# Weights are git-ignored. Provide them one of two ways:
#   1) set the CHECKPOINTS_URL build variable to a .tar.gz of ai-engine/checkpoints (palm_*.pt/.joblib and face/w600k_mbf.onnx), or
#   2) mount a Railway volume at /app/ai-engine/checkpoints and upload the files there.
ARG CHECKPOINTS_URL=""
RUN mkdir -p /app/ai-engine/checkpoints \
    && if [ -n "$CHECKPOINTS_URL" ]; then \
         curl -fsSL "$CHECKPOINTS_URL" | tar -xz -C /app/ai-engine/checkpoints; \
       fi

WORKDIR /app/backend
ENV COOKIE_SECURE=true
EXPOSE 8000

# Railway injects $PORT. Run migrations, then serve. One worker: each worker loads its own model copy.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers --forwarded-allow-ips='*'"]
