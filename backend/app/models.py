from datetime import date, datetime
from typing import Any

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Index, Numeric, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

Hours = Numeric(8, 2, asdecimal=False)
Timestamp = DateTime(timezone=True)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('employee','manager','admin')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(160), unique=True)  # sempre em minúsculas
    job_title: Mapped[str | None] = mapped_column(String(160))
    manager: Mapped[str | None] = mapped_column(String(160))  # gestor direto, como texto (coluna da planilha)
    team: Mapped[str | None] = mapped_column(String(160))
    # employee | manager (gestor do RH) | admin (conta técnica) — ver rules/people.py
    role: Mapped[str] = mapped_column(String(20), default="employee")
    active: Mapped[bool] = mapped_column(default=True)
    deactivated_at: Mapped[datetime | None] = mapped_column(Timestamp)
    password_hash: Mapped[str | None] = mapped_column(Text)
    must_change: Mapped[bool] = mapped_column(default=True)
    last_login_at: Mapped[datetime | None] = mapped_column(Timestamp)


class UserSession(Base):
    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(Timestamp)


class LoginAttempt(Base):
    """Senhas erradas por e-mail. Fica no banco porque a API roda em várias instâncias."""

    __tablename__ = "login_attempts"

    email: Mapped[str] = mapped_column(String(200), primary_key=True)
    count: Mapped[int]
    expires_at: Mapped[datetime] = mapped_column(Timestamp)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Identificador fixo: o frontend usa para escolher a cor (tokens de design) e a importação, para reconhecer.
    key: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    short: Mapped[str] = mapped_column(String(60))
    min_hours: Mapped[float | None] = mapped_column(Hours)
    max_hours: Mapped[float | None] = mapped_column(Hours)
    sort: Mapped[int] = mapped_column(default=0)


class Training(Base):
    __tablename__ = "trainings"
    __table_args__ = (
        CheckConstraint("status IN ('pending','approved','rejected')", name="ck_trainings_status"),
        CheckConstraint("source IN ('employee','hr','import')", name="ck_trainings_source"),
        Index("ix_trainings_user_cycle", "user_id", "cycle_date"),
        Index("ix_trainings_status", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    name: Mapped[str] = mapped_column(String(200))
    institution: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    hours: Mapped[float] = mapped_column(Hours)
    completion_date: Mapped[date | None]
    # Data que define o ano em que as horas contam: a de conclusão. Ela é obrigatória, mas registros antigos
    # podem estar sem: neles vale a data de envio.
    cycle_date: Mapped[date]
    status: Mapped[str] = mapped_column(String(20))
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    # employee: enviado pela pessoa · hr: lançado pelo RH · import: planilha
    source: Mapped[str] = mapped_column(String(20))
    batch_id: Mapped[str | None] = mapped_column(String(60))
    cert_key: Mapped[str | None] = mapped_column(String(200), index=True)  # arquivo no bucket/pasta
    cert_name: Mapped[str | None] = mapped_column(String(200))
    cert_type: Mapped[str | None] = mapped_column(String(60))
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(Timestamp)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None] = mapped_column(Timestamp)
    # Nome e data antes da primeira edição (original_name nulo = nunca editado). Com eles, a importação
    # reconhece uma planilha antiga e não cadastra de novo o que o RH corrigiu.
    original_name: Mapped[str | None] = mapped_column(String(200))
    original_date: Mapped[date | None]

    user: Mapped[User] = relationship(foreign_keys=[user_id])
    category: Mapped[Category] = relationship()
    creator: Mapped[User | None] = relationship(foreign_keys=[created_by])
    reviewer: Mapped[User | None] = relationship(foreign_keys=[reviewed_by])


class TrainingChange(Base):
    """Uma edição feita pelo RH em um treinamento."""

    __tablename__ = "training_changes"

    id: Mapped[int] = mapped_column(primary_key=True)
    training_id: Mapped[int] = mapped_column(ForeignKey("trainings.id", ondelete="CASCADE"), index=True)
    changed_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    changed_at: Mapped[datetime] = mapped_column(Timestamp)
    fields: Mapped[list[dict[str, Any]]] = mapped_column(JSON)  # [{field, from, to}], só o que mudou

    author: Mapped[User] = relationship()


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(Text)
