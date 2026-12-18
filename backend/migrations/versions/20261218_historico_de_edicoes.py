"""Edição de treinamentos: histórico das alterações e os dados originais, usados para reconhecer a planilha.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-18 09:00:00
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("trainings", sa.Column("original_name", sa.String(length=200), nullable=True))
    op.add_column("trainings", sa.Column("original_date", sa.Date(), nullable=True))
    op.create_table(
        "training_changes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("training_id", sa.Integer(), nullable=False),
        sa.Column("changed_by", sa.Integer(), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("fields", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["changed_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["training_id"], ["trainings.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_training_changes_training_id"), "training_changes", ["training_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_training_changes_training_id"), table_name="training_changes")
    op.drop_table("training_changes")
    op.drop_column("trainings", "original_date")
    op.drop_column("trainings", "original_name")
