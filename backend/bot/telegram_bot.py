"""MVP-2: тот же AI-администратор в Telegram (второй канал, общее ядро).

Запуск:  TELEGRAM_TOKEN=... python -m bot.telegram_bot   (из starter/backend)
Клиентский сценарий: пользователь открывает t.me/<bot>?start=fitdemo —
tenant берётся из deep link, поэтому один бот может обслуживать несколько клубов.
Менеджеру в этот же бот/чат приходят уведомления о лидах (в проде — MANAGER_CHAT_ID).
"""
import os

import httpx
from aiogram import Bot, Dispatcher, F, Router
from aiogram.filters import CommandStart
from aiogram.types import CallbackData, InlineKeyboardButton, InlineKeyboardMarkup, Message

API_URL = os.getenv("API_URL", "http://localhost:8000").rstrip("/")
DEFAULT_TENANT = os.getenv("TENANT_SLUG", "fitdemo")
TOKEN = os.getenv("TELEGRAM_TOKEN", "")

router = Router()


class Quick(CallbackData, prefix="q"):
    tenant: str
    key: str


QUICK = {
    "price": "Сколько стоит абонемент?",
    "trial": "Записаться на пробное",
    "info": "Расписание и адрес",
    "human": "Нужен оператор",
}


def keyboard(tenant: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text=t, callback_data=Quick(tenant=tenant, key=k).pack())
         for k, t in QUICK.items()]
    ])


async def ask_api(tenant: str, text: str, session_id: str, source: str = "telegram") -> dict:
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{API_URL}/api/chat", json={
            "tenant": tenant, "session_id": session_id, "message": text, "source": source})
        r.raise_for_status()
        return r.json()


def tenant_of(message: Message) -> str:
    """tenant храним в session_id вида tg:<user_id>:<tenant> — просто и без БД для MVP."""
    parts = (message.text or "").split()
    if len(parts) > 1 and parts[1].startswith("fit"):
        return parts[1]
    return DEFAULT_TENANT


@router.message(CommandStart())
async def start(message: Message):
    tenant = tenant_of(message)
    await message.answer(
        "Здравствуйте! Я AI-администратор фитнес-клуба. Подскажу по абонементам и услугам, "
        "заявку на пробное занятие передам администратору. Что вас интересует?",
        reply_markup=keyboard(tenant))


@router.callback_query(F.data.startswith("q:"))
async def quick(callback):
    data = Quick.unpack(callback.data)
    sid = f"tg:{callback.from_user.id}:{data.tenant}"
    res = await ask_api(data.tenant, QUICK[data.key], sid)
    await callback.message.answer(res.get("reply", "Попробуйте написать текстом."))
    await callback.answer()


@router.message(F.text)
async def text_message(message: Message):
    tenant = DEFAULT_TENANT
    sid = f"tg:{message.from_user.id}:{tenant}"
    try:
        res = await ask_api(tenant, message.text, sid)
        await message.answer(res.get("reply", "Попробуйте написать текстом."))
    except Exception:
        await message.answer("Сервис временно недоступен. Попробуйте ещё раз через минуту.")


async def main():
    if not TOKEN:
        raise SystemExit("Задайте TELEGRAM_TOKEN (токен от @BotFather)")
    bot = Bot(TOKEN)
    dp = Dispatcher()
    dp.include_router(router)
    await dp.start_polling(bot)


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
