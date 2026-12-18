from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..clock import now
from ..database import LOCK_PEOPLE, lock
from ..deps import Db, Manager
from ..errors import bad_request, check, forbidden, not_found
from ..models import User
from ..rules.people import (
    PERSON_FIELDS,
    admin_account_problem,
    clean_person,
    deactivate_problem,
    import_commit_problem,
    person_problem,
    reset_password_problem,
    resolve_people_import,
    role_problem,
)
from ..security import clear_failures, end_all_sessions, hash_password, provisional_password

router = APIRouter(tags=["Funcionários"])

PUBLIC_FIELDS = (*PERSON_FIELDS, "id", "role", "active", "deactivated_at", "must_change", "last_login_at")


class Person(BaseModel):
    name: str = ""
    email: str = ""
    job_title: str | None = None
    manager: str | None = None
    team: str | None = None
    role: str | None = None


class ActiveChange(BaseModel):
    active: bool


class UserIds(BaseModel):
    ids: list[int] = []


class PersonRow(BaseModel):
    """Linha da planilha. Coluna que não existe na planilha não é enviada."""

    line: int
    name: Any = None
    email: Any = None
    job_title: Any = None
    manager: Any = None
    team: Any = None


class PeopleImport(BaseModel):
    rows: list[PersonRow] = Field(max_length=20000)
    commit: bool = False  # false só confere; true grava
    expect_deactivate: int | None = None


def user_view(user: User, me: User) -> dict[str, Any]:
    return {f: getattr(user, f) for f in PUBLIC_FIELDS} | {"reset_password_problem": reset_password_problem(me, user)}


def all_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.name)))


def get_person(db: Session, user_id: int, me: User) -> User:
    user = db.get(User, user_id)
    if not user:
        raise not_found("Funcionário não encontrado.")
    if problem := admin_account_problem(me, user):
        raise forbidden(problem)
    return user


def deactivate(db: Session, users: list[User]) -> None:
    """Desligamento: encerra as sessões e retira o acesso de gestor. O histórico é mantido."""
    for user in users:
        user.active, user.deactivated_at, user.role = False, now(), "employee"
    end_all_sessions(db, [u.id for u in users])


def reactivate(user: User) -> None:
    user.active, user.deactivated_at = True, None


def set_provisional_password(user: User) -> dict[str, str]:
    """A senha só aparece na resposta desta chamada; no banco fica o hash."""
    password = provisional_password()
    user.password_hash, user.must_change = hash_password(password, random=True), True
    return {"name": user.name, "email": user.email, "password": password}


@router.get("/users")
def list_users(me: Manager, db: Db):
    return [user_view(u, me) for u in all_users(db)]


@router.get("/employees")
def list_employees(me: Manager, db: Db):
    """Lista curta dos ativos, para escolher participantes."""
    query = select(User).where(User.active).order_by(User.name)
    return [{f: getattr(u, f) for f in ("id", "name", "email", "team")} for u in db.scalars(query)]


@router.post("/users")
def create_user(body: Person, me: Manager, db: Db):
    lock(db, LOCK_PEOPLE)
    users, person, role = all_users(db), clean_person(body.model_dump()), body.role or "employee"
    check(person_problem(person, users) or role_problem(me, None, role, users))
    user = User(**person, role=role)
    password = set_provisional_password(user)
    db.add(user)
    db.commit()
    return password


@router.put("/users/{user_id}")
def update_user(user_id: int, body: Person, me: Manager, db: Db):
    lock(db, LOCK_PEOPLE)
    users, user, person = all_users(db), get_person(db, user_id, me), clean_person(body.model_dump())
    role = body.role or user.role
    check(person_problem(person, users, user.id) or role_problem(me, user, role, users))
    for field, value in (person | {"role": role}).items():
        setattr(user, field, value)
    db.commit()
    return user_view(user, me)


@router.put("/users/{user_id}/active")
def set_active(user_id: int, body: ActiveChange, me: Manager, db: Db):
    user = get_person(db, user_id, me)
    if body.active:
        reactivate(user)
    else:
        check(deactivate_problem(me, user))
        deactivate(db, [user])
    db.commit()
    return user_view(user, me)


@router.post("/users/passwords")
def reset_passwords(body: UserIds, me: Manager, db: Db):
    """Gera senhas provisórias para uma ou várias pessoas."""
    people = [get_person(db, i, me) for i in dict.fromkeys(body.ids)]
    if not people:
        raise bad_request("Nenhum funcionário selecionado.")
    for user in people:
        check(reset_password_problem(me, user))
    passwords = [set_provisional_password(u) for u in people]
    end_all_sessions(db, [u.id for u in people])
    clear_failures(db, [u.email for u in people])
    db.commit()
    return {"passwords": passwords}


@router.post("/users/import")
def import_people(body: PeopleImport, me: Manager, db: Db):
    if not body.rows:
        raise bad_request("A planilha não tem linhas.")
    if body.commit:
        lock(db, LOCK_PEOPLE)
    users = all_users(db)
    result = resolve_people_import([r.model_dump(exclude_unset=True) for r in body.rows], users, me)
    if not body.commit:
        return result

    check(import_commit_problem(result, body.expect_deactivate))
    by_id = {u.id: u for u in users}
    passwords = []
    for row in result["rows"]:
        if row["status"] == "new":
            user = User(**{f: row.get(f) for f in PERSON_FIELDS}, role="employee")
            passwords.append(set_provisional_password(user))
            db.add(user)
        elif row["status"] in ("updated", "reactivated"):
            user = by_id[row["user_id"]]
            for change in row["changes"]:  # os nomes dos campos vêm de PERSON_FIELDS, nunca da planilha
                setattr(user, change["field"], change["to"])
            if row["status"] == "reactivated":
                reactivate(user)
    deactivate(db, [by_id[u["id"]] for u in result["deactivate"]])
    db.commit()
    return result | {"passwords": passwords}
