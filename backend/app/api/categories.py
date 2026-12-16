from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..deps import Db, Manager, Me
from ..errors import bad_request, not_found
from ..models import Category, Setting
from ..rules.people import MAX_MANAGERS
from ..rules.text import parse_number
from ..rules.trainings import DEFAULT_ANNUAL_GOAL

router = APIRouter(tags=["Categorias e regras"])

GOAL = "annual_goal"


class Limits(BaseModel):
    """Em branco = sem mínimo / sem máximo."""

    min_hours: float | str | None = None
    max_hours: float | str | None = None


class SettingsChange(BaseModel):
    annual_goal: float | str


def all_categories(db: Session) -> list[Category]:
    return list(db.scalars(select(Category).order_by(Category.sort)))


def annual_goal(db: Session) -> float:
    setting = db.get(Setting, GOAL)
    return float(setting.value) if setting else DEFAULT_ANNUAL_GOAL


def category_view(c: Category) -> dict[str, Any]:
    return {f: getattr(c, f) for f in ("id", "key", "name", "short", "min_hours", "max_hours")}


def parse_limit(value: float | str | None) -> float | None:
    if value is None or not str(value).strip():
        return None
    number = parse_number(value)
    if number is None or not 0 <= number <= 10000:
        raise bad_request("Valores inválidos.")
    return number


@router.get("/categories")
def list_categories(me: Me, db: Db):
    return [category_view(c) for c in all_categories(db)]


@router.put("/categories/{category_id}")
def update_category(category_id: int, body: Limits, me: Manager, db: Db):
    category = db.get(Category, category_id)
    if not category:
        raise not_found("Categoria não encontrada.")
    low, high = parse_limit(body.min_hours), parse_limit(body.max_hours)
    if high == 0:
        raise bad_request("O máximo precisa ser maior que zero.")
    if low is not None and high is not None and low > high:
        raise bad_request("O mínimo não pode ser maior que o máximo.")
    category.min_hours, category.max_hours = low, high
    db.commit()
    return category_view(category)


@router.get("/settings")
def get_settings(me: Me, db: Db):
    return {"annual_goal": annual_goal(db), "max_managers": MAX_MANAGERS}


@router.put("/settings")
def update_settings(body: SettingsChange, me: Manager, db: Db):
    goal = parse_number(body.annual_goal)
    if goal is None or not 0 < goal <= 10000:
        raise bad_request("Meta anual inválida.")
    db.merge(Setting(key=GOAL, value=str(goal)))
    db.commit()
    return {"annual_goal": goal, "max_managers": MAX_MANAGERS}
