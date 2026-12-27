"""Ядро диалога — общее для виджета и Telegram (один «мозг», два канала).

MVP-логика:
1) intent-детекторы (лид / передача человеку) — до LLM, детерминированно;
2) поиск по базе знаний;
3) если задан LLM_API_KEY — ответ через OpenAI-compatible API строго по контексту;
   если нет — mock-ответ из найденных фрагментов (демо работает без ключей).
В проде сюда добавляются tool calling (create_lead, handoff) и pgvector вместо kb.py.
"""
import re
import uuid

import httpx

from .config import LLM_API_KEY, LLM_BASE_URL, LLM_MODEL, TENANTS
from .kb import get_kb

PHONE_RE = re.compile(r"^\+?[\d][\d\s()\-]{9,}$")
LEAD_WORDS = ("пробн", "записа", "оставь заявку", "перезвоните", "хочу тренир", "хочу прийти")
HANDOFF_WORDS = ("оператор", "человек", "менеджер", "администратор клуба", "жалоб", "недоволен", "соедините")

SYSTEM_PROMPT = """Ты — AI-администратор фитнес-клуба. Отвечай кратко, вежливо и только на основе КОНТЕКСТА ниже.
Правила:
- Не придумывай цены, расписание, наличие мест и условия, которых нет в контексте.
- Если ответа в контексте нет — честно скажи, что передашь вопрос сотруднику клуба.
- Не давай медицинских рекомендаций и персональных программ тренировок.
- Не меняй абонементы, не делай возвратов, не подтверждай запись на конкретное время.
- Цель диалога: ответить на вопрос и при необходимости собрать имя и телефон для заявки на пробное занятие.
"""


class Store:
    """Демо-хранилище в памяти. В проде заменить PostgreSQL (leads, sessions, messages)."""

    def __init__(self):
        self.sessions: dict[str, dict] = {}
        self.leads: list[dict] = []

    def session(self, tenant: str, session_id: str | None) -> dict:
        sid = session_id or uuid.uuid4().hex
        return self.sessions.setdefault(sid, {"id": sid, "tenant": tenant, "messages": [], "lead": None})

    def add_lead(self, tenant: str, name: str | None, phone: str, source: str, session_id: str | None, comment: str = "") -> dict:
        lead = {"id": uuid.uuid4().hex[:8], "tenant": tenant, "name": name, "phone": phone,
                "source": source, "session_id": session_id, "comment": comment}
        self.leads.append(lead)
        # TODO(prod): POST в CRM/webhook + уведомление менеджеру в Telegram (MANAGER_CHAT_ID).
        return lead


STORE = Store()


def _mock_answer(query: str, hits: list[dict]) -> str:
    """Аккуратный ответ без LLM: берём только строки фрагмента, релевантные запросу."""
    from .kb import _tokens  # локальный импорт: избегаем цикла на старте

    q = _tokens(query)
    lines: list[str] = []
    for hit in hits:
        for line in hit["text"].splitlines():
            s = line.strip().lstrip("# ").strip()
            if len(s) < 15:
                continue
            if q & _tokens(s):
                lines.append(s)
    lines = lines[:4] or [hits[0]["text"][:500]]
    intro = "По информации клуба:\n" if len(lines) > 1 else ""
    return intro + "\n".join(lines)


async def _llm_reply(message: str, context: str) -> str:
    payload = {
        "model": LLM_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT + "\n\nКОНТЕКСТ:\n" + context},
            {"role": "user", "content": message},
        ],
        "temperature": 0.2,
    }
    headers = {"Authorization": f"Bearer {LLM_API_KEY}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{LLM_BASE_URL}/chat/completions", json=payload, headers=headers)
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()


async def handle_message(tenant_slug: str, message: str, session_id: str | None = None,
                         source: str = "web") -> dict:
    tenant = TENANTS.get(tenant_slug)
    if not tenant:
        raise ValueError(f"Unknown tenant: {tenant_slug}")
    session = STORE.session(tenant_slug, session_id)
    session["messages"].append({"role": "user", "text": message})
    text = message.strip()
    low = text.lower()
    result = {"session_id": session["id"], "intent": "faq", "handoff": False, "lead_captured": False, "sources": []}

    # 1) Телефон прислали после просьбы оставить контакт -> это лид.
    if session.get("awaiting_phone") and PHONE_RE.match(text.replace(" ", "")) is not None or (
        session.get("awaiting_phone") and len(re.sub(r"\D", "", text)) >= 10
    ):
        STORE.add_lead(tenant_slug, session.get("lead_name"), text, source, session["id"])
        session["awaiting_phone"] = False
        result.update(intent="lead", lead_captured=True,
                      reply="Спасибо! Заявка принята и передана администратору клуба — он перезвонит и подтвердит время пробного занятия.")
        session["messages"].append({"role": "assistant", "text": result["reply"]})
        return result

    # 2) Передача человеку.
    if any(w in low for w in HANDOFF_WORDS):
        ask = "Понял обращение." if "жалоб" in low else "Конечно, передаю диалог сотруднику клуба."
        result.update(intent="handoff", handoff=True,
                      reply=f"{ask} Краткое содержание переписки уже передано менеджеру. Если удобно, оставьте телефон прямо здесь — администратор перезвонит.")
        session["awaiting_phone"] = True
        session["messages"].append({"role": "assistant", "text": result["reply"]})
        return result

    # 3) Намерение записаться.
    if any(w in low for w in LEAD_WORDS):
        session["awaiting_phone"] = True
        result.update(intent="lead_request",
                      reply="Замечательно! Оставьте, пожалуйста, номер телефона — администратор перезвонит и подтвердит удобное время пробного занятия. Можно также оставить заявку кнопкой ниже, если она появилась.")
        session["messages"].append({"role": "assistant", "text": result["reply"]})
        return result

    # 4) Обычный вопрос: поиск по базе -> LLM или mock-ответ.
    hits = get_kb(tenant_slug).search(text, top_k=2)
    result["sources"] = [h["source"] for h in hits]
    if not hits:
        result.update(intent="handoff", handoff=True,
                      reply="Не нашёл точного ответа в информации клуба и не хочу вводить в заблуждение — передал вопрос сотруднику. Оставьте телефон, и администратор ответит лично.")
        session["awaiting_phone"] = True
        session["messages"].append({"role": "assistant", "text": result["reply"]})
        return result

    context = "\n\n---\n\n".join(h["text"] for h in hits)
    if LLM_API_KEY:
        try:
            reply = await _llm_reply(text, context)
        except Exception:
            reply = _mock_answer(text, hits)
    else:
        reply = _mock_answer(text, hits)
    result["reply"] = reply
    session["messages"].append({"role": "assistant", "text": reply})
    return result
