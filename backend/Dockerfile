FROM python:3.13-slim AS builder

WORKDIR /app
# Dependencies come from the hash-locked file (regenerate it with pip-compile, see
# docs/development.md), so a new or tampered release can't reach production unreviewed.
COPY requirements.lock .
RUN pip install --no-cache-dir --prefix=/install --require-hashes -r requirements.lock
COPY pyproject.toml .
COPY app ./app
RUN pip install --no-cache-dir --prefix=/install --no-deps .

FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY --from=builder /install /usr/local
COPY app ./app

RUN useradd --create-home --uid 1000 appuser
USER appuser

EXPOSE 8001
# - create_app is a factory (there is no module-level `app`).
# - No --proxy-headers: the app reads Fly-Client-IP itself (BEHIND_FLY_PROXY), and
#   trusting X-Forwarded-For from anyone would let clients pick their own IP.
# - No access log: it would store every visitor's IP, which the privacy policy says
#   we don't do.
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8001", "--no-access-log"]
