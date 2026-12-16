"""Add hospital ownership to patients without assigning legacy records.

Revision ID: 0002_patient_hospital_scope
Revises: 0001_initial_schema
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_patient_hospital_scope"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("patients")}
    unique_constraints = inspector.get_unique_constraints("patients")
    has_global_external_unique = any(
        constraint.get("column_names") == ["external_patient_id"]
        for constraint in unique_constraints
    )
    has_tenant_external_unique = any(
        constraint.get("name") == "uq_patient_hospital_external_id"
        for constraint in unique_constraints
    )

    if bind.dialect.name == "sqlite":
        naming_convention = {"uq": "uq_%(table_name)s_%(column_0_name)s"}
        with op.batch_alter_table(
            "patients", recreate="always", naming_convention=naming_convention
        ) as batch:
            if "hospital_id" not in columns:
                batch.add_column(sa.Column("hospital_id", sa.Uuid(as_uuid=False), nullable=True))
                batch.create_foreign_key(
                    "fk_patients_hospital_id_hospitals", "hospitals", ["hospital_id"], ["id"]
                )
                batch.create_index("ix_patients_hospital_id", ["hospital_id"])
            if has_global_external_unique and not has_tenant_external_unique:
                batch.drop_constraint("uq_patients_external_patient_id", type_="unique")
                batch.create_unique_constraint(
                    "uq_patient_hospital_external_id", ["hospital_id", "external_patient_id"]
                )
    else:
        if "hospital_id" not in columns:
            op.add_column(
                "patients",
                sa.Column(
                    "hospital_id",
                    sa.Uuid(as_uuid=False),
                    sa.ForeignKey("hospitals.id", name="fk_patients_hospital_id_hospitals"),
                    nullable=True,
                ),
            )
            op.create_index("ix_patients_hospital_id", "patients", ["hospital_id"])
        if has_global_external_unique and not has_tenant_external_unique:
            constraint_name = next(
                constraint["name"]
                for constraint in unique_constraints
                if constraint.get("column_names") == ["external_patient_id"]
            )
            op.drop_constraint(constraint_name, "patients", type_="unique")
            op.create_unique_constraint(
                "uq_patient_hospital_external_id",
                "patients",
                ["hospital_id", "external_patient_id"],
            )


def downgrade() -> None:
    raise RuntimeError("Patient hospital assignments must not be discarded by downgrading.")
