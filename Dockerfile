# BioOne backend (FastAPI + shared palm/face engine) for Railway. No torch: palm is numpy HOG, face is OpenCV YuNet + SFace.
# Build context is the repo root, because the backend imports ../ai-engine.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

# libgomp for OpenCV/numpy; libglib/libgl are not needed with opencv-python-headless.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

# Backend runtime deps (listed in backend/pyproject.toml, minus bioone-ai which is installed below).
RUN pip install "fastapi>=0.115" "uvicorn[standard]>=0.30" "sqlalchemy>=2.0" "psycopg[binary]>=3.2" \
    "alembic>=1.13" "pydantic-settings>=2.4" "argon2-cffi>=23.1" "itsdangerous>=2.2.0"

# Editable install keeps bioone_ai.paths.REPO_ROOT == /app, so checkpoints resolve to /app/ai-engine/checkpoints.
COPY ai-engine/pyproject.toml ai-engine/README.md /app/ai-engine/
COPY ai-engine/bioone_ai /app/ai-engine/bioone_ai
RUN pip install -e /app/ai-engine --no-deps && pip install "numpy>=2.0" "pillow>=10.0" "opencv-python-headless>=4.10,<5" "onnxruntime>=1.18"

COPY backend/app /app/backend/app
COPY backend/alembic /app/backend/alembic
COPY backend/alembic.ini /app/backend/alembic.ini

# Face weights (YuNet + SFace, OpenCV Zoo; MiniFASNet liveness, Minivision via uniface-weights; all Apache-2.0) are git-ignored, so fetch them at build time and verify the hash.
# The palm engine needs no weights. CHECKPOINTS_URL (optional .tar.gz) or a volume at /app/ai-engine/checkpoints still works.
ARG CHECKPOINTS_URL=""
RUN mkdir -p /app/ai-engine/checkpoints/face \
    && cd /app/ai-engine/checkpoints/face \
    && curl -fsSL -o face_detection_yunet_2023mar.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx \
    && curl -fsSL -o face_recognition_sface_2021dec.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx \
    && echo "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4  face_detection_yunet_2023mar.onnx" | sha256sum -c - \
    && echo "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79  face_recognition_sface_2021dec.onnx" | sha256sum -c - \
    && curl -fsSL -o minifasnet_v2.onnx https://huggingface.co/yakhyo/uniface-weights/resolve/main/minifasnet_v2.onnx \
    && curl -fsSL -o minifasnet_v1se.onnx https://huggingface.co/yakhyo/uniface-weights/resolve/main/minifasnet_v1se.onnx \
    && echo "b32929adc2d9c34b9486f8c4c7bc97c1b69bc0ea9befefc380e4faae4e463907  minifasnet_v2.onnx" | sha256sum -c - \
    && echo "ebab7f90c7833fbccd46d3a555410e78d969db5438e169b6524be444862b3676  minifasnet_v1se.onnx" | sha256sum -c - \
    && if [ -n "$CHECKPOINTS_URL" ]; then curl -fsSL "$CHECKPOINTS_URL" | tar -xz -C /app/ai-engine/checkpoints; fi

WORKDIR /app/backend
ENV COOKIE_SECURE=true
EXPOSE 8000

# Railway injects $PORT. Run migrations, then serve. One worker: each worker loads its own model copy.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers --forwarded-allow-ips='*'"]
