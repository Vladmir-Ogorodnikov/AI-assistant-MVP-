"""FastAPI: публичный API виджета/бота, демо-страница, виджет, админка лидов.

Запуск:  uvicorn app.main:app --port 8000   (из папки backend)
Демо:    http://localhost:8000/
"""
import time
from collections import defaultdict

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .config import ADMIN_TOKEN, ALLOWED_ORIGINS, DEMO_PATH, LLM_API_KEY, TENANTS, WIDGET_PATH
from .chat_service import STORE, handle_message

app = FastAPI(title="AI-администратор фитнес-клуба — MVP core", version="0.1.0")
app.mount("/assets", StaticFiles(directory=DEMO_PATH.parent / "assets"), name="assets")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# --- минимальный антиспам-лимит для демо (в проде — Redis + лимиты на тенанта) ---
_hits: dict[str, list[float]] = defaultdict(list)


def rate_limit(key: str, limit: int = 30, window: int = 60) -> None:
    now = time.time()
    _hits[key] = [t for t in _hits[key] if now - t < window]
    if len(_hits[key]) >= limit:
        raise HTTPException(429, "Слишком много обращений, попробуйте чуть позже")
    _hits[key].append(now)


class ChatIn(BaseModel):
    tenant: str = "fitdemo"
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=2000)
    source: str = "web"


class LeadIn(BaseModel):
    tenant: str = "fitdemo"
    session_id: str | None = None
    name: str | None = Field(default=None, max_length=100)
    phone: str = Field(min_length=7, max_length=30)
    consent: bool = False
    comment: str = Field(default="", max_length=500)


@app.get("/health")
def health():
    return {"status": "ok", "llm_mode": "deepseek-api" if LLM_API_KEY else "mock-kb"}


@app.get("/widget.js")
def widget_js():
    if not WIDGET_PATH.exists():
        raise HTTPException(404, "widget.js not found")
    return FileResponse(WIDGET_PATH, media_type="application/javascript")


def _demo_page():
    if not DEMO_PATH.exists():
        raise HTTPException(404, "demo-site/index.html not found")
    return FileResponse(DEMO_PATH, media_type="text/html")


@app.get("/")
def root():
    """Главная страница MVP-стенда: сайт фитнес-клуба с плашкой AI-администратора."""
    return _demo_page()


@app.get("/demo")
def demo():
    return _demo_page()


@app.get("/privacy-demo", response_class=HTMLResponse)
def privacy_demo():
    """Демо-страница политики (абстрактные данные). Перед пилотом заменить реальной политикой клуба."""
    return """<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Политика обработки персональных данных (демо)</title>
<link rel="icon" href="/assets/mark.svg">
<link rel="stylesheet" href="/assets/club.css">
<body><main class="wrap block policy">
<a class="brand" href="/"><img src="/assets/mark.svg" alt="">Форма</a>
<h1>Политика обработки персональных данных</h1>
<p>Это демонстрационная версия для MVP. Клуб «ФОРМА» и все данные на сайте вымышлены.</p>
<p>Нажимая «Отправить заявку», посетитель передаёт имя и номер телефона исключительно для связи
по заявке на пробное занятие. Данные не передаются третьим лицам в рекламных целях, хранятся
ограниченное время и удаляются по запросу владельца данных.</p>
<p>Перед коммерческим запуском текст заменяется утверждённой политикой оператора персональных
данных конкретного клуба с учётом требований применимого законодательства.</p>
<p><a class="text-btn" href="/">← Вернуться на сайт</a></p>
</main></body></html>"""


@app.get("/api/public/config")
def public_config(tenant: str = "fitdemo"):
    """Публичная конфигурация виджета. Без секретов: только оформление и тексты."""
    cfg = TENANTS.get(tenant)
    if not cfg:
        raise HTTPException(404, "tenant not found")
    return cfg


@app.post("/api/chat")
async def chat(body: ChatIn, request: Request):
    rate_limit(f"chat:{request.client.host if request.client else '?'}")
    try:
        return await handle_message(body.tenant, body.message, body.session_id, body.source)
    except ValueError as e:
        raise HTTPException(404, str(e))


@app.post("/api/leads")
def create_lead(body: LeadIn, request: Request):
    if body.tenant not in TENANTS:
        raise HTTPException(404, "tenant not found")
    if not body.consent:
        raise HTTPException(400, "Требуется согласие на обработку персональных данных")
    rate_limit(f"lead:{request.client.host if request.client else '?'}", limit=10)
    lead = STORE.add_lead(body.tenant, body.name, body.phone, "web-widget", body.session_id, body.comment)
    # TODO(prod): уведомление менеджеру (Telegram/email) + POST в CRM/webhook клуба.
    return {"ok": True, "lead_id": lead["id"]}


@app.get("/api/admin/leads")
def admin_leads(x_admin_token: str | None = Header(default=None)):
    if x_admin_token != ADMIN_TOKEN:
        raise HTTPException(401, "bad admin token")
    return {"leads": STORE.leads, "sessions_count": len(STORE.sessions)}


@app.get("/api/admin/sessions/{session_id}")
def admin_session(session_id: str, x_admin_token: str | None = Header(default=None)):
    if x_admin_token != ADMIN_TOKEN:
        raise HTTPException(401, "bad admin token")
    s = STORE.sessions.get(session_id)
    if not s:
        raise HTTPException(404, "session not found")
    return s
