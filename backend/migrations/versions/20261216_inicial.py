"""Tabelas iniciais, as 4 categorias e a meta anual.

Revision ID: 0001
Revises:
Create Date: 2026-12-16 11:22:53.117564
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    categories = op.create_table(
        "categories",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("key", sa.String(length=30), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("short", sa.String(length=60), nullable=False),
        sa.Column("min_hours", sa.Numeric(precision=8, scale=2, asdecimal=False), nullable=True),
        sa.Column("max_hours", sa.Numeric(precision=8, scale=2, asdecimal=False), nullable=True),
        sa.Column("sort", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("key"),
    )
    op.create_table(
        "login_attempts",
        sa.Column("email", sa.String(length=200), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("email"),
    )
    settings = op.create_table(
        "settings",
        sa.Column("key", sa.String(length=40), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("key"),
    )
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("email", sa.String(length=160), nullable=False),
        sa.Column("job_title", sa.String(length=160), nullable=True),
        sa.Column("manager", sa.String(length=160), nullable=True),
        sa.Column("team", sa.String(length=160), nullable=True),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("deactivated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("password_hash", sa.Text(), nullable=True),
        sa.Column("must_change", sa.Boolean(), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("role IN ('employee','manager','admin')", name="ck_users_role"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_table(
        "sessions",
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("token_hash"),
    )
    op.create_index(op.f("ix_sessions_user_id"), "sessions", ["user_id"], unique=False)
    op.create_table(
        "trainings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("institution", sa.String(length=200), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("hours", sa.Numeric(precision=8, scale=2, asdecimal=False), nullable=False),
        sa.Column("completion_date", sa.Date(), nullable=True),
        sa.Column("cycle_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("source", sa.String(length=20), nullable=False),
        sa.Column("batch_id", sa.String(length=60), nullable=True),
        sa.Column("cert_key", sa.String(length=200), nullable=True),
        sa.Column("cert_name", sa.String(length=200), nullable=True),
        sa.Column("cert_type", sa.String(length=60), nullable=True),
        sa.Column("created_by", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_by", sa.Integer(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("source IN ('employee','hr','import')", name="ck_trainings_source"),
        sa.CheckConstraint("status IN ('pending','approved','rejected')", name="ck_trainings_status"),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["categories.id"],
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_trainings_cert_key"), "trainings", ["cert_key"], unique=False)
    op.create_index("ix_trainings_status", "trainings", ["status"], unique=False)
    op.create_index("ix_trainings_user_cycle", "trainings", ["user_id", "cycle_date"], unique=False)

    op.bulk_insert(
        categories,
        [
            dict(zip(("id", "key", "name", "short", "min_hours", "max_hours", "sort"), row, strict=True))
            for row in (
                (1, "tecnicos", "Treinamentos Técnicos e Comportamentais", "Técnicos e Comportamentais", 10, 80, 0),
                (2, "ingles", "Aulas de Inglês", "Inglês", 10, 80, 1),
                (3, "negocio", "Treinamentos das regras de negócio", "Regra de negócio", None, 15, 2),
                (4, "eventos", "Eventos Corporativos e Processos Marlabs", "Eventos e Processos", 5, 15, 3),
            )
        ],
    )
    op.execute("SELECT setval(pg_get_serial_sequence('categories', 'id'), 4)")
    op.bulk_insert(settings, [{"key": "annual_goal", "value": "100"}])


def downgrade() -> None:
    op.drop_index("ix_trainings_user_cycle", table_name="trainings")
    op.drop_index("ix_trainings_status", table_name="trainings")
    op.drop_index(op.f("ix_trainings_cert_key"), table_name="trainings")
    op.drop_table("trainings")
    op.drop_index(op.f("ix_sessions_user_id"), table_name="sessions")
    op.drop_table("sessions")
    op.drop_table("users")
    op.drop_table("settings")
    op.drop_table("login_attempts")
    op.drop_table("categories")
