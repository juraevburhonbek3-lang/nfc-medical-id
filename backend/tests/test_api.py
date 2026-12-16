import pytest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.core.config import settings
from app.core.security import hash_password
from app.db.session import Base
from app.main import app
from app.models.entities import AccessLog, Hospital, Patient, StaffUser


def _login(client: TestClient, login: str) -> str:
    response = client.post(
        "/api/v1/auth/login",
        json={"login": login, "password": "synthetic-password"},
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def test_patient_endpoints_are_hospital_scoped_and_audited(api):
    client = api["client"]
    token = _login(client, "doctor-a")
    headers = {"Authorization": f"Bearer {token}"}

    response = client.get("/api/v1/patients", headers=headers)
    assert response.status_code == 200
    assert [patient["family_name"] for patient in response.json()] == ["Demo-A"]
    search_response = client.get(
        "/api/v1/patients",
        params={"q": "Demo-B"},
        headers=headers,
    )
    assert search_response.status_code == 200
    assert search_response.json() == []

    own_patient = client.get(
        f"/api/v1/patients/{api['patient_a_id']}",
        headers=headers,
    )
    assert own_patient.status_code == 200
    assert own_patient.json()["family_name"] == "Demo-A"

    response = client.get(
        f"/api/v1/patients/{api['patient_b_id']}",
        headers=headers,
    )
    assert response.status_code == 404
    denied = response.json()
    missing = client.get("/api/v1/patients/does-not-exist", headers=headers)
    assert missing.status_code == 404
    assert missing.json() == denied

    with api["session_factory"]() as db:
        actions = set(db.scalars(select(AccessLog.action)))
    assert {"patient.search", "patient.view", "patient.view_denied"} <= actions


def test_login_me_and_missing_token(api):
    client = api["client"]
    token = _login(client, "doctor-a")
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert response.json()["login"] == "doctor-a"
    assert response.json()["hospital_id"] == api["hospital_a_id"]

    response = client.get("/api/v1/patients")
    assert response.status_code == 401

    with api["session_factory"]() as db:
        actions = list(db.scalars(select(AccessLog.action)))
    assert "auth.rejected" in actions


def test_failed_login_is_audited_without_storing_credentials(api):
    response = api["client"].post(
        "/api/v1/auth/login",
        json={"login": "not-a-real-user", "password": "synthetic-password"},
    )
    assert response.status_code == 401

    with api["session_factory"]() as db:
        event = db.scalar(
            select(AccessLog).where(AccessLog.action == "staff.login_failed")
        )
    assert event is not None
    assert event.staff_user_id is None
    assert event.hospital_id is None
    assert event.purpose is None


def test_local_frontend_origin_can_make_api_login_preflight(api):
    response = api["client"].options(
        "/api/v1/auth/login",
        headers={
            "Origin": "http://127.0.0.1:8765",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:8765"


def test_health_endpoint_identifies_this_api_for_frontend_preflight(api):
    response = api["client"].get("/health")
    assert response.status_code == 200
    assert response.json()["service"] == "nfc-medical-id-api"


def test_wrong_role_is_denied_and_audited(api):
    client = api["client"]
    token = _login(client, "viewer-a")
    response = client.post(
        "/api/v1/patients",
        headers={"Authorization": f"Bearer {token}"},
        json={"family_name": "Created", "given_name": "Forbidden"},
    )
    assert response.status_code == 403

    with api["session_factory"]() as db:
        assert db.scalar(
            select(AccessLog).where(AccessLog.action == "authorization.denied")
        )


def test_patient_update_and_delete_are_tenant_scoped(api):
    client = api["client"]
    token = _login(client, "admin-a")
    headers = {"Authorization": f"Bearer {token}"}

    response = client.put(
        f"/api/v1/patients/{api['patient_a_id']}",
        headers=headers,
        json={"family_name": "Updated-Synthetic", "given_name": "Patient"},
    )
    assert response.status_code == 200
    assert response.json()["family_name"] == "Updated-Synthetic"

    foreign = client.put(
        f"/api/v1/patients/{api['patient_b_id']}",
        headers=headers,
        json={"family_name": "Forbidden"},
    )
    assert foreign.status_code == 404

    delete_foreign = client.delete(
        f"/api/v1/patients/{api['patient_b_id']}",
        headers=headers,
    )
    assert delete_foreign.status_code == 404


def test_logout_revokes_token_and_refresh_issues_new_access_token(api):
    client = api["client"]
    token = _login(client, "admin-a")
    headers = {"Authorization": f"Bearer {token}"}

    logout = client.post("/api/v1/auth/logout", headers=headers)
    assert logout.status_code == 204

    revoked = client.get("/api/v1/auth/me", headers=headers)
    assert revoked.status_code == 401

    token = _login(client, "admin-a")
    refreshed = client.post("/api/v1/auth/refresh", headers={"Authorization": f"Bearer {token}"})
    assert refreshed.status_code == 200
    assert refreshed.json()["access_token"]


def test_admin_staff_management_stays_in_same_hospital(api):
    client = api["client"]
    token = _login(client, "admin-a")
    headers = {"Authorization": f"Bearer {token}"}

    create = client.post(
        "/api/v1/admin/staff",
        headers=headers,
        json={"login": "new-viewer-a", "password": "synthetic-password-1", "role": "viewer"},
    )
    assert create.status_code == 201
    assert create.json()["hospital_id"] == api["hospital_a_id"]

    listing = client.get("/api/v1/admin/staff", headers=headers)
    assert listing.status_code == 200
    assert "new-viewer-a" in {staff["login"] for staff in listing.json()}

    staff_id = create.json()["id"]
    updated = client.put(
        f"/api/v1/admin/staff/{staff_id}",
        headers=headers,
        json={"role": "doctor", "is_active": True},
    )
    assert updated.status_code == 200
    assert updated.json()["role"] == "doctor"


def test_password_reset_request_and_confirm_are_tokenized(api):
    client = api["client"]
    request = client.post(
        "/api/v1/auth/password-reset/request",
        json={"login": "admin-a"},
    )
    assert request.status_code == 200
    assert "code" in request.json()

    confirm = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={
            "login": "admin-a",
            "code": request.json()["code"],
            "new_password": "new-synthetic-password",
        },
    )
    assert confirm.status_code == 204

    old_login = client.post(
        "/api/v1/auth/login",
        json={"login": "admin-a", "password": "synthetic-password"},
    )
    assert old_login.status_code == 401


def test_patient_creation_uses_staff_hospital_and_external_ids_are_tenant_scoped(api):
    client = api["client"]
    token_a = _login(client, "doctor-a")
    payload = {
        "family_name": "Created",
        "given_name": "Synthetic",
        "external_patient_id": "DEMO-EXT-1",
        "hospital_id": api["hospital_b_id"],
    }
    response = client.post(
        "/api/v1/patients",
        headers={"Authorization": f"Bearer {token_a}"},
        json=payload,
    )
    assert response.status_code == 201

    token_b = _login(client, "doctor-b")
    response_b = client.post(
        "/api/v1/patients",
        headers={"Authorization": f"Bearer {token_b}"},
        json=payload,
    )
    assert response_b.status_code == 201

    with api["session_factory"]() as db:
        created = list(
            db.scalars(
                select(Patient).where(Patient.external_patient_id == "DEMO-EXT-1")
            )
        )
        create_events = list(
            db.scalars(select(AccessLog).where(AccessLog.action == "patient.create"))
        )
    assert {patient.hospital_id for patient in created} == {
        api["hospital_a_id"],
        api["hospital_b_id"],
    }
    assert len(create_events) == 2


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setattr(settings, "environment", "test")
    monkeypatch.setattr(settings, "secret_key", "test-only-signing-secret-for-api-tests")
    monkeypatch.setattr(settings, "access_token_minutes", 15)

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    with session_factory() as db:
        hospital_a = Hospital(name="Synthetic Hospital A")
        hospital_b = Hospital(name="Synthetic Hospital B")
        db.add_all([hospital_a, hospital_b])
        db.flush()
        password_hash = hash_password("synthetic-password")
        db.add_all(
            [
                StaffUser(
                    hospital_id=hospital_a.id,
                    login="doctor-a",
                    password_hash=password_hash,
                    role="doctor",
                ),
                StaffUser(
                    hospital_id=hospital_b.id,
                    login="doctor-b",
                    password_hash=password_hash,
                    role="doctor",
                ),
                StaffUser(
                    hospital_id=hospital_a.id,
                    login="viewer-a",
                    password_hash=password_hash,
                    role="viewer",
                ),
                StaffUser(
                    hospital_id=hospital_a.id,
                    login="admin-a",
                    password_hash=password_hash,
                    role="admin",
                ),
            ]
        )
        patient_a = Patient(
            hospital_id=hospital_a.id,
            family_name="Demo-A",
            given_name="Patient",
        )
        patient_b = Patient(
            hospital_id=hospital_b.id,
            family_name="Demo-B",
            given_name="Patient",
        )
        db.add_all([patient_a, patient_b])
        db.commit()
        hospital_a_id = hospital_a.id
        hospital_b_id = hospital_b.id
        patient_b_id = patient_b.id
        patient_a_id = patient_a.id

    def override_get_db():
        with session_factory() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            yield {
                "client": client,
                "session_factory": session_factory,
                "hospital_a_id": hospital_a_id,
                "hospital_b_id": hospital_b_id,
                "patient_a_id": patient_a_id,
                "patient_b_id": patient_b_id,
            }
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
