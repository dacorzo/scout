FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

RUN useradd --create-home --shell /usr/sbin/nologin app
USER app

# Listo para publicar: sin recarga automática, 2 procesos y el puerto que pida el
# servicio (PORT; 8000 si no hay). El registro de cada petición lo hace el backend.
ENV PORT=8000 \
    WEB_CONCURRENCY=2
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:crear_app --factory --host 0.0.0.0 --port ${PORT} --workers ${WEB_CONCURRENCY} --no-access-log --proxy-headers --forwarded-allow-ips='*'"]
