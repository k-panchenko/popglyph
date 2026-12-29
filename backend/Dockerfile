FROM ghcr.io/astral-sh/uv:0.9.18 AS uv
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* && useradd --create-home factory && install -d -o factory /app/data
COPY --from=uv /uv /usr/local/bin/
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev
ENV PATH="/app/backend/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1
COPY shared /app/shared
COPY backend/app app
USER factory
CMD ["python", "-m", "app"]
