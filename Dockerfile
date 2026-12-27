FROM python:3.12-slim

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY backend ./backend
COPY widget ./widget
COPY demo-site ./demo-site

WORKDIR /app/backend
EXPOSE 8000
# Render (и любой хостинг) передают порт через PORT; локально по умолчанию 8000.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
