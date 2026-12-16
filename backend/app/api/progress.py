from collections import defaultdict
from typing import Any

from fastapi import APIRouter
from sqlalchemy import extract, func, select
from sqlalchemy.orm import Session

from ..clock import today
from ..deps import Db, Manager, Me, require_manager
from ..errors import not_found
from ..models import Training, User
from ..rules.trainings import summarize_progress
from .auth import count_pending
from .categories import all_categories, annual_goal, category_view

router = APIRouter(tags=["Progresso"])

cycle_year = extract("year", Training.cycle_date)
cycle_month = extract("month", Training.cycle_date)


def cycle_years(db: Session, user_id: int | None = None) -> list[int]:
    """Anos com treinamentos (de uma pessoa ou de todos) e o atual, do mais novo para o mais antigo."""
    query = select(cycle_year).distinct()
    if user_id:
        query = query.where(Training.user_id == user_id)
    return sorted({int(y) for y in db.scalars(query)} | {today().year}, reverse=True)


def progress_for(db: Session, user_ids: list[int], year: int) -> dict[int, dict[str, Any]]:
    categories, goal = all_categories(db), annual_goal(db)
    query = (
        select(Training.user_id, Training.category_id, Training.status, func.sum(Training.hours))
        .where(Training.user_id.in_(user_ids), Training.status.in_(("approved", "pending")), cycle_year == year)
        .group_by(Training.user_id, Training.category_id, Training.status)
    )
    hours: dict[int, dict[tuple[int, str], float]] = defaultdict(dict)
    for user_id, category_id, status, total in db.execute(query):
        hours[user_id][category_id, status] = float(total)
    return {i: summarize_progress(categories, hours[i], goal) for i in user_ids}


@router.get("/years")
def list_years(me: Me, db: Db, scope: str = ""):
    if scope == "all":
        require_manager(me)
        return cycle_years(db)
    return cycle_years(db, me.id)


@router.get("/progress")
def get_progress(me: Me, db: Db, user_id: int | None = None, year: int | None = None):
    user_id, year = user_id or me.id, year or today().year
    if user_id != me.id:
        require_manager(me)
    user = db.get(User, user_id)
    if not user:
        raise not_found("Funcionário não encontrado.")
    fields = ("id", "name", "email", "job_title", "manager", "team", "role", "active", "deactivated_at")
    return {
        "user": {f: getattr(user, f) for f in fields},
        "year": year,
        "years": cycle_years(db, user_id),
        **progress_for(db, [user_id], year)[user_id],
    }


@router.get("/overview")
def get_overview(me: Manager, db: Db, year: int | None = None):
    """Resultados da empresa: só funcionários ativos (desativados e o admin ficam de fora)."""
    year = year or today().year
    people = list(db.scalars(select(User).where(User.active, User.role != "admin").order_by(User.name)))
    progress = progress_for(db, [u.id for u in people], year)
    query = (
        select(cycle_month, func.sum(Training.hours))
        .join(Training.user)
        .where(User.active, Training.status == "approved", cycle_year == year)
        .group_by(cycle_month)
    )
    by_month = {int(month): float(total) for month, total in db.execute(query)}
    return {
        "year": year,
        "years": cycle_years(db),
        "goal": annual_goal(db),
        "monthly": [by_month.get(m, 0) for m in range(1, 13)],
        "pending_count": count_pending(db),
        "categories": [category_view(c) for c in all_categories(db)],
        "employees": [{f: getattr(u, f) for f in ("id", "name", "email", "team")} | progress[u.id] for u in people],
    }
