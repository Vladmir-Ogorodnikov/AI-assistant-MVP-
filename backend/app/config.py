"""Настройки MVP. В проде значения приходят из переменных окружения / секретов."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # backend
STARTER_DIR = BASE_DIR.parent                               # корень репозитория/
KB_DIR = BASE_DIR / "kb"
WIDGET_PATH = STARTER_DIR / "widget" / "widget.js"
DEMO_PATH = STARTER_DIR / "demo-site" / "index.html"

ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "demo-change-me")
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()] or ["*"]

# LLM: DeepSeek API (OpenAI-compatible). Ключ задаётся ТОЛЬКО через env хостинга,
# никогда не коммитится в репозиторий. Старые имена LLM_* поддерживаются для совместимости.
LLM_API_KEY = os.getenv("DEEPSEEK_API_KEY") or os.getenv("LLM_API_KEY", "")
LLM_BASE_URL = (os.getenv("DEEPSEEK_BASE_URL") or os.getenv("LLM_BASE_URL", "https://api.deepseek.com")).rstrip("/")
LLM_MODEL = os.getenv("DEEPSEEK_MODEL") or os.getenv("LLM_MODEL", "deepseek-chat")

# Telegram подключим чуть позже: пока username пуст, виджет кнопку Telegram не показывает.
TELEGRAM_BOT_USERNAME = os.getenv("TELEGRAM_BOT_USERNAME", "")
MANAGER_CHAT_ID = os.getenv("MANAGER_CHAT_ID", "")

# Публичная (НЕ секретная) конфигурация тенанта fitdemo.
# В проде это берётся из БД по tenant_slug, здесь — демо-конфиг одного клуба.
TENANTS = {
    "fitdemo": {
        "slug": "fitdemo",
        "name": "ФОРМА — фитнес-клуб (демо)",
        "title": "AI-администратор",
        "subtitle": "на связи 24/7 · отвечает сразу",
        "welcome": "Здравствуйте! Я AI-администратор клуба ФОРМА. Подскажу по абонементам и услугам, а на пробное занятие оставлю заявку администратору. Что вас интересует?",
        "color": "#16a34a",
        "telegram_url": f"https://t.me/{TELEGRAM_BOT_USERNAME}" if TELEGRAM_BOT_USERNAME else "",
        "consent_url": "/privacy-demo",  # в проде: реальная политика обработки ПДн клуба
        "quick_replies": ["Сколько стоит абонемент?", "Записаться на пробное", "Расписание и адрес", "Нужен оператор"],
    }
}
