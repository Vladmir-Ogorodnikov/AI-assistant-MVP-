# AI-администратор для фитнес-клубов — MVP

Демо: сайт абстрактного фитнес-клуба «ФОРМА» с плашкой AI-ассистента. Ассистент отвечает по базе знаний клуба (тарифы, расписание, услуги, FAQ), ведёт на пробное занятие, собирает заявку и передаёт диалог человеку, если не знает ответа. LLM — **DeepSeek API**, ключ задаётся через переменные окружения хостинга.

- Полный разбор концепции, стек и инструкция по встраиванию на чужой сайт: [`docs/01_MVP_analysis_stack_widget_telegram.md`](docs/01_MVP_analysis_stack_widget_telegram.md)
- Деплой на бесплатный хостинг Railway без карты (сайт + ассистент одним сервисом): [`DEPLOY.md`](DEPLOY.md)

## Запуск локально

```bash
cd backend
pip install -r requirements.txt
cp ../.env.example ../.env.local   # и заполнить DEEPSEEK_API_KEY, либо оставить пустым (mock по базе знаний)
set -a; source ../.env.local; set +a
uvicorn app.main:app --port 8000
# http://localhost:8000/ — сайт с плашкой AI-администратора
```

Без ключа работает mock-режим: ответы достаются из `backend/kb/fitdemo/*.md` (демо-данные, заменить на реальные у пилота).

С DeepSeek:
```bash
DEEPSEEK_API_KEY=YOUR_DEEPSEEK_KEY uvicorn app.main:app --port 8000
```

## Docker / бесплатный хостинг

```bash
docker compose up --build        # локально: app :8000 + pgvector :5432
```
На Railway Free (без карты) сервис собирается из корневого `Dockerfile` по `railway.json` (см. `DEPLOY.md`): сайт и ассистент на одном домене `*.up.railway.app`. `render.yaml` оставлен как альтернатива.

## Подключить плашку к существующему сайту клуба

```html
<script src="https://ВАШ-API-ДОМЕН/widget.js"
        data-tenant="fitdemo"
        data-api="https://ВАШ-API-ДОМЕН" async></script>
```
Вставить перед `</body>`; домен сайта клуба — в `ALLOWED_ORIGINS` на сервере.

## Проверка за минуту

```bash
curl localhost:8000/health
curl -X POST localhost:8000/api/chat -H 'Content-Type: application/json' \
  -d '{"tenant":"fitdemo","session_id":"t1","message":"Сколько стоит абонемент на месяц?"}'
curl -X POST localhost:8000/api/chat -H 'Content-Type: application/json' \
  -d '{"tenant":"fitdemo","session_id":"t1","message":"Хочу записаться на пробное"}'
curl localhost:8000/api/admin/leads -H 'x-admin-token: demo-change-me'
```

## Структура

- `demo-site/index.html` — витринный сайт клуба (абстрактные данные), корень `/`
- `widget/widget.js` — плашка без зависимостей (Shadow DOM), ставится на любой сайт одной строкой
- `backend/app/main.py` — API: `/api/chat`, `/api/leads`, конфиг виджета, админка лидов
- `backend/app/chat_service.py` — ядро диалога: intent → поиск по БЗ → DeepSeek → лид/handoff
- `backend/kb/fitdemo/` — база знаний демо-клуба: тарифы, расписание, FAQ, правила
- `backend/bot/telegram_bot.py` — Telegram-бот поверх того же API (подключим следующим шагом)
- `Dockerfile`, `railway.json`, `DEPLOY.md` — деплой одним бесплатным сервисом без карты
