"""Dependências das rotas: banco, quem está logado e quem pode usar a gestão."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .database import get_db
from .errors import forbidden
from .models import User
from .rules.people import is_manager
from .security import session_user
from .storage import Storage, get_storage

Db = Annotated[Session, Depends(get_db)]
Files = Annotated[Storage, Depends(get_storage)]


def logged_user(request: Request, db: Db) -> User:
    user = session_user(db, request)
    if not user:
        raise HTTPException(401, "Sua sessão terminou. Entre novamente.")
    return user


LoggedUser = Annotated[User, Depends(logged_user)]


def current_user(user: LoggedUser) -> User:
    if user.must_change:
        raise forbidden("Troque a senha provisória para continuar.")
    return user


# Me: qualquer pessoa logada, com a senha definitiva · Manager: gestores do RH e admin geral
Me = Annotated[User, Depends(current_user)]


def require_manager(user: User) -> None:
    if not is_manager(user):
        raise forbidden("Acesso restrito aos gestores do RH.")


def current_manager(user: Me) -> User:
    require_manager(user)
    return user


Manager = Annotated[User, Depends(current_manager)]
