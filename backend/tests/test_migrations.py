import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, text


BACKEND_DIR = Path(__file__).resolve().parents[1]


def _upgrade(database_url: str) -> None:
    environment = os.environ.copy()
    environment["DATABASE_URL"] = database_url
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND_DIR,
        env=environment,
        check=True,
        capture_output=True,
        text=True,
    )


def test_migrations_create_current_schema_on_empty_database(tmp_path):
    database_url = f"sqlite:///{tmp_path / 'empty.db'}"
    _upgrade(database_url)

    engine = create_engine(database_url)
    inspector = inspect(engine)
    patient_columns = {column["name"] for column in inspector.get_columns("patients")}
    assert "hospital_id" in patient_columns
    assert inspector.get_foreign_keys("patients")[0]["referred_table"] == "hospitals"
    assert any(
        constraint["name"] == "uq_patient_hospital_external_id"
        for constraint in inspector.get_unique_constraints("patients")
    )
    staff_columns = {column["name"] for column in inspector.get_columns("staff_users")}
    assert {"token_version", "mfa_enabled", "mfa_secret"} <= staff_columns
    engine.dispose()


def test_upgrade_preserves_legacy_patients_without_guessing_ownership(tmp_path):
    database_url = f"sqlite:///{tmp_path / 'legacy.db'}"
    engine = create_engine(database_url)
    with engine.begin() as connection:
        connection.execute(
            text(
                "CREATE TABLE hospitals (id CHAR(32) PRIMARY KEY, name VARCHAR(200) NOT NULL, "
                "region_code VARCHAR(32), created_at DATETIME NOT NULL)"
            )
        )
        connection.execute(
            text(
                "CREATE TABLE patients (id CHAR(32) PRIMARY KEY, external_patient_id VARCHAR(100) UNIQUE, "
                "family_name VARCHAR(120) NOT NULL, given_name VARCHAR(120) NOT NULL, "
                "middle_name VARCHAR(120), birth_date DATE, sex VARCHAR(24), created_at DATETIME NOT NULL)"
            )
        )
        connection.execute(
            text(
                "INSERT INTO patients (id, external_patient_id, family_name, given_name, created_at) "
                "VALUES ('11111111111141118111111111111111', 'SYNTHETIC-OLD-1', 'Synthetic', 'Legacy', "
                "'2025-01-01 00:00:00')"
            )
        )
    engine.dispose()

    _upgrade(database_url)

    engine = create_engine(database_url)
    with engine.connect() as connection:
        patient = connection.execute(
            text(
                "SELECT external_patient_id, family_name, given_name, hospital_id "
                "FROM patients WHERE id = '11111111111141118111111111111111'"
            )
        ).one()
    assert patient == ("SYNTHETIC-OLD-1", "Synthetic", "Legacy", None)
    engine.dispose()
