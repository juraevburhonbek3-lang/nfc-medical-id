"""Create the existing backend schema when starting with an empty database.

Revision ID: 0001_initial_schema
Revises:
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "hospitals" not in existing:
        op.create_table(
            "hospitals",
            sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("region_code", sa.String(32)),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    if "staff_users" not in existing:
        op.create_table(
            "staff_users",
            sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
            sa.Column("hospital_id", sa.Uuid(as_uuid=False), sa.ForeignKey("hospitals.id"), nullable=False),
            sa.Column("login", sa.String(120), nullable=False),
            sa.Column("password_hash", sa.String(256), nullable=False),
            sa.Column("role", sa.String(24), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_staff_users_hospital_id", "staff_users", ["hospital_id"])
        op.create_index("ix_staff_users_login", "staff_users", ["login"], unique=True)
    if "patients" not in existing:
        op.create_table(
            "patients",
            sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
            sa.Column("external_patient_id", sa.String(100), unique=True),
            sa.Column("family_name", sa.String(120), nullable=False),
            sa.Column("given_name", sa.String(120), nullable=False),
            sa.Column("middle_name", sa.String(120)),
            sa.Column("birth_date", sa.Date()),
            sa.Column("sex", sa.String(24)),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    if "access_logs" not in existing:
        op.create_table(
            "access_logs",
            sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
            sa.Column("staff_user_id", sa.Uuid(as_uuid=False), sa.ForeignKey("staff_users.id")),
            sa.Column("patient_id", sa.Uuid(as_uuid=False), sa.ForeignKey("patients.id")),
            sa.Column("hospital_id", sa.Uuid(as_uuid=False), sa.ForeignKey("hospitals.id")),
            sa.Column("action", sa.String(80), nullable=False),
            sa.Column("purpose", sa.Text()),
            sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_access_logs_staff_user_id", "access_logs", ["staff_user_id"])
        op.create_index("ix_access_logs_patient_id", "access_logs", ["patient_id"])


def downgrade() -> None:
    raise RuntimeError("The baseline may include pre-existing tables and cannot be safely downgraded.")
