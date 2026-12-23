"""Regras de pontuação e importação de treinamentos. 1 hora = 1 MDU."""

import math
from collections.abc import Iterable, Mapping
from datetime import date
from typing import Any

from ..models import Category, User
from .people import counts_for_company
from .text import InvalidDate, clean, norm, parse_date, parse_hours

DEFAULT_ANNUAL_GOAL = 100


# ---------- Pontuação ----------
def category_status(min_hours: float | None, max_hours: float | None, approved: float) -> dict[str, Any]:
    """Horas aprovadas contam até o máximo da categoria; o mínimo é exigido para cumprir a meta."""
    if max_hours is not None and approved >= max_hours:
        status = "max"
    elif min_hours is not None and approved < min_hours:
        status = "below"
    elif min_hours is not None or max_hours is not None:
        status = "ok"
    else:
        status = "none"
    return {
        "status": status,
        "counted": approved if max_hours is None else min(approved, max_hours),
        "excess": 0 if max_hours is None else max(0, approved - max_hours),
        "missing": 0 if min_hours is None else max(0, min_hours - approved),
    }


def summarize_progress(
    categories: Iterable[Category], hours: Mapping[tuple[int, str], float], goal: float
) -> dict[str, Any]:
    """hours: horas da pessoa no ano por (category_id, "approved" | "pending")."""
    cats = []
    for c in categories:
        approved = hours.get((c.id, "approved"), 0)
        cats.append(
            {
                "id": c.id,
                "key": c.key,
                "name": c.name,
                "short": c.short,
                "min_hours": c.min_hours,
                "max_hours": c.max_hours,
                "approved": approved,
                "pending": hours.get((c.id, "pending"), 0),
                **category_status(c.min_hours, c.max_hours, approved),
            }
        )
    counted = sum(c["counted"] for c in cats)
    below = [c["short"] for c in cats if c["missing"] > 0]
    return {
        "categories": cats,
        "totals": {
            "approved": sum(c["approved"] for c in cats),
            "counted": counted,
            "pending": sum(c["pending"] for c in cats),
            "goal": goal,
            "goal_pct": min(100, math.floor(counted / goal * 100 + 0.5)),
            "missing_to_goal": max(0, goal - counted),
            "mins_missing": below,
            # meta cumprida = atingiu a meta anual de MDUs E todos os mínimos por categoria
            "met_goal": counted >= goal and not below,
        },
    }


# ---------- Importação de planilha ----------
# Pedaço do texto -> (categoria, é o nome de uma categoria antiga que foi unida a outra?)
_CATEGORY_HINTS = [
    ("ingles", "ingles", False),
    ("english", "ingles", False),
    ("regra", "negocio", False),
    ("tecnic", "tecnicos", False),
    ("comportament", "tecnicos", True),
    ("evento", "eventos", False),
    ("processo", "eventos", True),
]


def map_category(text: object, categories: Iterable[Category]) -> tuple[Category, bool] | None:
    """Converte a classificação da planilha (ex.: do Pipefy) para uma categoria atual."""
    wanted = norm(text)
    if not wanted:
        return None
    by_key = {c.key: c for c in categories}
    for c in by_key.values():
        if wanted in (norm(c.name), norm(c.short)):
            return c, False
    for hint, key, adjusted in _CATEGORY_HINTS:
        if hint in wanted and key in by_key:
            return by_key[key], adjusted
    return None


def duplicate_key(user_id: int, name: str, completion_date: date | None) -> tuple[int, str, date | None]:
    return user_id, norm(name), completion_date


def resolve_trainings_import(
    rows: list[dict[str, Any]], users: list[User], categories: list[Category], existing: set[tuple]
) -> list[dict[str, Any]]:
    """Confere cada linha: {line, email, employee, category, course, institution, hours, date}.

    existing: duplicate_key() dos treinamentos já cadastrados (não recusados).
    """
    people = [u for u in users if counts_for_company(u)]
    by_email = {u.email: u for u in people}
    by_name = {norm(u.name): u for u in people}
    inactive = {norm(v): u for u in users if not u.active for v in (u.name, u.email)}
    seen: set[tuple] = set()
    result = []

    for row in rows:
        email, employee = norm(row.get("email")), norm(row.get("employee"))
        out: dict[str, Any] = {
            "line": row["line"],
            "course": clean(row.get("course"), 200),
            "institution": clean(row.get("institution"), 200) or None,
            "user_id": None, "user_name": None,
            "category_id": None, "category_key": None, "category_name": None,
            "hours": None, "date": None, "adjusted_from": None, "message": "",
        }  # fmt: skip
        errors = []

        if user := (email and by_email.get(email)) or (employee and by_name.get(employee)):
            out |= {"user_id": user.id, "user_name": user.name}
        elif gone := inactive.get(email or employee):
            errors.append(f"Funcionário desativado: {gone.name}")
        elif email or employee:
            errors.append(f"Funcionário não encontrado: {clean(row.get('email')) or clean(row.get('employee'))}")
        else:
            errors.append("Funcionário não informado")

        original = clean(row.get("category"))
        if found := map_category(original, categories):
            category, adjusted = found
            out |= {"category_id": category.id, "category_key": category.key, "category_name": category.name}
            out["adjusted_from"] = original if adjusted else None
        else:
            errors.append(f"Classificação desconhecida: {original}" if original else "Classificação não informada")

        if not out["course"]:
            errors.append("Nome do treinamento não informado")

        out["hours"] = parse_hours(row.get("hours"))
        if out["hours"] is None:
            given = clean(row.get("hours"))
            errors.append(f"Horas inválidas: {given}" if given else "Quantidade de horas não informada")

        try:
            out["date"] = parse_date(row.get("date"))
            if out["date"] is None:
                errors.append("Data de conclusão não informada")
        except InvalidDate as e:
            errors.append(str(e))

        if errors:
            out |= {"status": "error", "message": " · ".join(errors)}
            result.append(out)
            continue

        key = duplicate_key(out["user_id"], out["course"], out["date"])
        if key in existing:
            out |= {"status": "duplicate", "message": "Já cadastrado para este funcionário (mesmo nome e data)"}
        elif key in seen:
            out |= {"status": "duplicate", "message": "Linha repetida na planilha"}
        elif out["adjusted_from"]:
            message = f'Categoria ajustada: "{out["adjusted_from"]}" → "{out["category_name"]}"'
            out |= {"status": "adjusted", "message": message}
        else:
            out["status"] = "ok"
        seen.add(key)
        result.append(out)
    return result
