from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..clock import now
from ..deps import Db, LoggedUser
from ..errors import bad_request, check, forbidden
from ..models import Setting, Training, User
from ..rules.people import is_manager, password_problem
from ..rules.text import clean_email
from ..sample_data import SAMPLE_ACCOUNTS, SAMPLE_FLAG, SAMPLE_PASSWORD
from ..security import (
    clear_failures,
    end_all_sessions,
    end_session,
    hash_password,
    is_blocked,
    register_failure,
    start_session,
    verify_password,
)

router = APIRouter(tags=["Acesso"])


class Login(BaseModel):
    email: str = ""
    password: str = ""


class PasswordChange(BaseModel):
    current: str = ""
    new: str = ""


def count_pending(db: Session, user_id: int | None = None) -> int:
    """Envios em análise: da pessoa ou, sem user_id, de todos os funcionários ativos."""
    query = select(func.count()).select_from(Training).where(Training.status == "pending")
    if user_id is None:
        query = query.join(Training.user).where(User.active)
    else:
        query = query.where(Training.user_id == user_id)
    return db.scalar(query) or 0


def me_view(db: Session, me: User) -> dict[str, Any]:
    return {f: getattr(me, f) for f in ("id", "name", "email", "team", "role", "must_change")} | {
        "my_pending": count_pending(db, me.id),
        "approvals": count_pending(db) if is_manager(me) else 0,
    }


@router.get("/auth/info")
def auth_info(db: Db):
    """Contas de exemplo para a tela de entrada. Só existem na base criada com dados de exemplo."""
    if not db.get(Setting, SAMPLE_FLAG):
        return {"sample": None}
    return {"sample": {"password": SAMPLE_PASSWORD, "accounts": SAMPLE_ACCOUNTS}}


@router.post("/auth/login")
def login(body: Login, response: Response, db: Db):
    email = clean_email(body.email)
    if is_blocked(db, email):
        raise HTTPException(429, "Muitas tentativas. Aguarde 15 minutos ou peça uma nova senha a um gestor do RH.")
    user = db.scalar(select(User).where(User.email == email))
    if not verify_password(body.password[:200], user.password_hash if user else None) or not user:
        register_failure(db, email)
        raise HTTPException(401, "E-mail ou senha incorretos.")
    # só quem acertou a senha fica sabendo que o usuário existe e está desativado
    if not user.active:
        raise forbidden("Usuário desativado. Em caso de dúvida, procure o RH.")
    clear_failures(db, [email])
    start_session(db, response, user)
    user.last_login_at = now()
    db.commit()
    return me_view(db, user)


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Db):
    end_session(db, request, response)
    db.commit()
    return {"ok": True}


@router.post("/auth/password")
def change_password(body: PasswordChange, response: Response, me: LoggedUser, db: Db):
    if is_blocked(db, me.email):
        raise HTTPException(429, "Muitas tentativas. Aguarde 15 minutos.")
    if not verify_password(body.current[:200], me.password_hash):
        register_failure(db, me.email)
        raise bad_request("Senha atual incorreta.")
    check(password_problem(body.new))
    if body.new == body.current:
        raise bad_request("A nova senha precisa ser diferente da atual.")
    me.password_hash = hash_password(body.new)
    me.must_change = False
    end_all_sessions(db, [me.id])  # derruba outros aparelhos e renova este
    start_session(db, response, me)
    db.commit()
    return me_view(db, me)


@router.get("/me")
def get_me(me: LoggedUser, db: Db):
    return me_view(db, me)
