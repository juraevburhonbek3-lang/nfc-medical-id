"""Add staff token revocation, MFA and password reset state.

Revision ID: 0003_staff_security_controls
Revises: 0002_patient_hospital_scope
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_staff_security_controls"
down_revision = "0002_patient_hospital_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("staff_users")}

    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("staff_users") as batch:
            if "token_version" not in columns:
                batch.add_column(sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"))
            if "mfa_enabled" not in columns:
                batch.add_column(sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
            if "mfa_secret" not in columns:
                batch.add_column(sa.Column("mfa_secret", sa.String(64)))
            if "password_reset_code_hash" not in columns:
                batch.add_column(sa.Column("password_reset_code_hash", sa.String(256)))
            if "password_reset_expires_at" not in columns:
                batch.add_column(sa.Column("password_reset_expires_at", sa.DateTime(timezone=True)))
    else:
        if "token_version" not in columns:
            op.add_column("staff_users", sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"))
        if "mfa_enabled" not in columns:
            op.add_column("staff_users", sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
        if "mfa_secret" not in columns:
            op.add_column("staff_users", sa.Column("mfa_secret", sa.String(64)))
        if "password_reset_code_hash" not in columns:
            op.add_column("staff_users", sa.Column("password_reset_code_hash", sa.String(256)))
        if "password_reset_expires_at" not in columns:
            op.add_column("staff_users", sa.Column("password_reset_expires_at", sa.DateTime(timezone=True)))

    with op.batch_alter_table("staff_users") as batch:
        batch.alter_column("token_version", server_default=None)
        batch.alter_column("mfa_enabled", server_default=None)


def downgrade() -> None:
    raise RuntimeError("Security state must not be discarded by downgrading.")
