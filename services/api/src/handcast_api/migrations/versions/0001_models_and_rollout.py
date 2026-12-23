"""Models and the live rollout."""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.create_table(
        "models",
        sa.Column("version", sa.String(), primary_key=True),
        sa.Column("url", sa.String(), nullable=False),
        sa.Column("sha256", sa.String(), nullable=False),
        sa.Column("revoked", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("sha256 ~ '^[0-9a-f]{64}$'", name="models_sha256_check"),
    )
    op.create_table(
        "rollout",
        sa.Column("id", sa.Integer(), primary_key=True, server_default="1"),
        sa.Column("champion_version", sa.String(), sa.ForeignKey("models.version")),
        sa.Column("challenger_version", sa.String(), sa.ForeignKey("models.version")),
        sa.Column("challenger_percent", sa.Integer(), server_default="0", nullable=False),
        sa.CheckConstraint("id = 1", name="rollout_single_row_check"),
        sa.CheckConstraint(
            "challenger_percent BETWEEN 0 AND 100", name="rollout_challenger_percent_check"
        ),
    )
    op.execute("INSERT INTO rollout DEFAULT VALUES")


def downgrade() -> None:
    op.drop_table("rollout")
    op.drop_table("models")
