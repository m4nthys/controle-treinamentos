"""Senhas, sessões e bloqueio de tentativas de login."""

import base64
import hashlib
import hmac
import secrets
import unicodedata
from datetime import timedelta

from fastapi import Request, Response
from sqlalchemy import case, delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .clock import now
from .config import get_settings
from .models import LoginAttempt, User, UserSession

# ---------- Senhas ----------
COST = 2**15
# Senha provisória é aleatória (~50 bits) e trocada no 1º acesso: o custo menor não a
# enfraquece e permite gerar centenas de uma vez na importação da planilha.
COST_RANDOM = 2**11


def _derive(password: str, salt: bytes, cost: int) -> bytes:
    data = unicodedata.normalize("NFKC", password).encode()
    return hashlib.scrypt(data, salt=salt, n=cost, r=8, p=1, maxmem=256 * cost * 8, dklen=32)


def hash_password(password: str, *, random: bool = False) -> str:
    cost, salt = COST_RANDOM if random else COST, secrets.token_bytes(16)
    digest = _derive(password, salt, cost)
    return f"scrypt${cost}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str | None) -> bool:
    # Sem usuário (ou sem senha), confere contra um hash qualquer para a resposta levar o mesmo tempo.
    _, cost, salt, digest = (stored or _DUMMY_HASH).split("$")
    matches = hmac.compare_digest(_derive(password, base64.b64decode(salt), int(cost)), base64.b64decode(digest))
    return matches and stored is not None


_DUMMY_HASH = hash_password(secrets.token_hex())


def provisional_password() -> str:
    """~50 bits, sem caracteres que se confundem (0/o, 1/l/i)."""
    chars = "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(10))
    return f"{chars[:5]}-{chars[5:]}"


# ---------- Sessões ----------
# O navegador recebe um token aleatório em cookie HttpOnly; no banco fica só o hash dele.
COOKIE = "sid"


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _cookie_options() -> dict:
    return {"path": "/", "httponly": True, "samesite": "strict", "secure": get_settings().cookie_secure}


def start_session(db: Session, response: Response, user: User) -> None:
    token, lifetime = secrets.token_urlsafe(32), timedelta(hours=get_settings().session_hours)
    db.execute(delete(UserSession).where(UserSession.expires_at < now()))
    db.add(UserSession(token_hash=_token_hash(token), user_id=user.id, expires_at=now() + lifetime))
    response.set_cookie(COOKIE, token, max_age=int(lifetime.total_seconds()), **_cookie_options())


def session_user(db: Session, request: Request) -> User | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    return db.scalar(
        select(User)
        .join(UserSession, UserSession.user_id == User.id)
        .where(UserSession.token_hash == _token_hash(token), UserSession.expires_at > now(), User.active)
    )


def end_session(db: Session, request: Request, response: Response) -> None:
    if token := request.cookies.get(COOKIE):
        db.execute(delete(UserSession).where(UserSession.token_hash == _token_hash(token)))
    response.delete_cookie(COOKIE, **_cookie_options())


def end_all_sessions(db: Session, user_ids: list[int]) -> None:
    db.execute(delete(UserSession).where(UserSession.user_id.in_(user_ids)))


# ---------- Tentativas de login ----------
# 5 senhas erradas para o mesmo e-mail bloqueiam novas tentativas por 15 minutos.
MAX_TRIES = 5
BLOCK_TIME = timedelta(minutes=15)


def is_blocked(db: Session, email: str) -> bool:
    attempt = db.get(LoginAttempt, email, populate_existing=True)
    return attempt is not None and attempt.expires_at > now() and attempt.count >= MAX_TRIES


def register_failure(db: Session, email: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.expires_at < now(), LoginAttempt.email != email))
    stmt = insert(LoginAttempt).values(email=email, count=1, expires_at=now() + BLOCK_TIME)
    db.execute(
        stmt.on_conflict_do_update(
            index_elements=[LoginAttempt.email],
            set_={
                "count": case((LoginAttempt.expires_at < now(), 1), else_=LoginAttempt.count + 1),
                "expires_at": stmt.excluded.expires_at,
            },
        )
    )
    db.commit()


def clear_failures(db: Session, emails: list[str]) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.email.in_(emails)))
