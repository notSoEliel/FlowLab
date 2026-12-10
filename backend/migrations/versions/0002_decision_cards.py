"""Store project decision cards backed by simulation runs."""

import sqlalchemy as sa
from alembic import op

revision = "0002_decision_cards"
down_revision = "0001_project_storage"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "decision_cards",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "project_id",
            sa.Uuid(),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "baseline_run_id", sa.Uuid(), sa.ForeignKey("simulation_runs.id", ondelete="SET NULL")
        ),
        sa.Column(
            "alternative_run_id",
            sa.Uuid(),
            sa.ForeignKey("simulation_runs.id", ondelete="SET NULL"),
        ),
        sa.Column("title", sa.String(100), nullable=False),
        sa.Column("conclusion", sa.String(600)),
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index("ix_decision_cards_project", "decision_cards", ["project_id"])
    op.create_index(
        "uq_decision_cards_pinned_project",
        "decision_cards",
        ["project_id"],
        unique=True,
        postgresql_where=sa.text("pinned"),
    )


def downgrade() -> None:
    op.drop_table("decision_cards")
