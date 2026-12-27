"""Загрузка базы знаний и примитивный поиск — стартовый mock-RAG для демо.

Продовой вариант (см. план в корне): чанки в PostgreSQL + pgvector,
эмбеддинги и гибридный поиск. Интерфейс search() сохранить, реализацию заменить.
"""
import re
from pathlib import Path

from .config import KB_DIR

_WORD = re.compile(r"[а-яёa-z0-9]{3,}", re.I)


def _tokens(text: str) -> set[str]:
    return {w.lower() for w in _WORD.findall(text)}


class KnowledgeBase:
    def __init__(self, tenant_slug: str):
        self.tenant_slug = tenant_slug
        self.chunks: list[dict] = []
        folder = KB_DIR / tenant_slug
        if folder.exists():
            for md in sorted(folder.glob("*.md")):
                text = md.read_text(encoding="utf-8")
                # Режем по заголовкам и абзацам; в проде — 500–800 токенов, overlap 100.
                parts = [p.strip() for p in re.split(r"\n(?=#{1,3}\s)", text) if p.strip()]
                for part in parts:
                    if len(part) >= 40:
                        self.chunks.append({"source": md.name, "text": part, "tokens": _tokens(part)})

    def search(self, query: str, top_k: int = 2) -> list[dict]:
        q = _tokens(query)
        scored = []
        for ch in self.chunks:
            score = len(q & ch["tokens"])
            if score:
                scored.append((score, ch))
        scored.sort(key=lambda x: x[0], reverse=True)
        return [{"source": ch["source"], "text": ch["text"]} for _, ch in scored[:top_k]]


_KBS: dict[str, KnowledgeBase] = {}


def get_kb(tenant_slug: str) -> KnowledgeBase:
    if tenant_slug not in _KBS:
        _KBS[tenant_slug] = KnowledgeBase(tenant_slug)
    return _KBS[tenant_slug]
