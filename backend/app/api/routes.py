from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import current_staff, require_roles
from app.core.audit import add_access_event
from app.core.config import settings
from app.core.security import (
    verify_password,
    create_access_token,
    generate_mfa_secret,
    verify_totp,
    hash_password,
)
from app.db.session import get_db
from app.models.entities import Hospital, Patient, StaffUser
from app.schemas.contracts import (
    LoginRequest,
    TokenResponse,
    PatientCreate,
    PatientOut,
    PatientUpdate,
    StaffOut,
    StaffCreate,
    StaffUpdate,
    HospitalOut,
    MfaSetupOut,
    PasswordResetRequest,
    PasswordResetConfirm,
)

router = APIRouter(prefix="/api/v1")

@router.post("/auth/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(StaffUser).where(StaffUser.login == data.login))
    if not user or not user.is_active or not verify_password(data.password, user.password_hash):
        add_access_event(db, "staff.login_failed", user)
        db.commit()
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    if user.mfa_enabled:
        if not data.mfa_code or not verify_totp(user.mfa_secret or "", data.mfa_code):
            add_access_event(db, "staff.mfa_failed", user)
            db.commit()
            raise HTTPException(status_code=401, detail="Требуется действительный MFA-код")
    token = create_access_token(user.id, user.role, user.hospital_id, user.token_version)
    add_access_event(db, "staff.login", user)
    db.commit()
    return TokenResponse(access_token=token, expires_in=settings.access_token_minutes * 60)

@router.get("/auth/me", response_model=StaffOut)
def me(user: StaffUser = Depends(current_staff)):
    return user

@router.get("/patients", response_model=list[PatientOut])
def list_patients(q: str | None = Query(default=None, max_length=120), user: StaffUser = Depends(current_staff), db: Session = Depends(get_db)):
    stmt = select(Patient).where(Patient.hospital_id == user.hospital_id)
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where((Patient.family_name.ilike(term)) | (Patient.given_name.ilike(term)))
    stmt = stmt.order_by(Patient.family_name, Patient.given_name).limit(100)
    patients = list(db.scalars(stmt))
    add_access_event(db, "patient.search", user)
    db.commit()
    return patients

@router.post("/patients", response_model=PatientOut, status_code=201)
def create_patient(data: PatientCreate, user: StaffUser = Depends(require_roles("receptionist", "doctor", "admin")), db: Session = Depends(get_db)):
    patient = Patient(**data.model_dump(), hospital_id=user.hospital_id)
    db.add(patient)
    try:
        db.flush()
        add_access_event(db, "patient.create", user, patient.id)
        db.commit()
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        add_access_event(db, "patient.create_denied", user)
        db.commit()
        raise HTTPException(status_code=409, detail="Пациент с таким внешним идентификатором уже существует")
    return patient

@router.get("/patients/{patient_id}", response_model=PatientOut)
def get_patient(patient_id: str, user: StaffUser = Depends(current_staff), db: Session = Depends(get_db)):
    patient = db.scalar(
        select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id)
    )
    if not patient:
        add_access_event(db, "patient.view_denied", user)
        db.commit()
        raise HTTPException(status_code=404, detail="Пациент не найден")
    add_access_event(db, "patient.view", user, patient.id)
    db.commit()
    return patient


@router.put("/patients/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: str,
    data: PatientUpdate,
    user: StaffUser = Depends(require_roles("receptionist", "doctor", "admin")),
    db: Session = Depends(get_db),
):
    patient = db.scalar(
        select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id)
    )
    if not patient:
        add_access_event(db, "patient.update_denied", user)
        db.commit()
        raise HTTPException(status_code=404, detail="Пациент не найден")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(patient, field, value)
    try:
        db.flush()
        add_access_event(db, "patient.update", user, patient.id)
        db.commit()
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        add_access_event(db, "patient.update_denied", user)
        db.commit()
        raise HTTPException(status_code=409, detail="Пациент с таким внешним идентификатором уже существует")
    return patient


@router.delete("/patients/{patient_id}", status_code=204)
def delete_patient(
    patient_id: str,
    user: StaffUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    patient = db.scalar(
        select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id)
    )
    if not patient:
        add_access_event(db, "patient.delete_denied", user)
        db.commit()
        raise HTTPException(status_code=404, detail="Пациент не найден")
    db.delete(patient)
    add_access_event(db, "patient.delete", user)
    db.commit()
    return None


@router.post("/auth/logout", status_code=204)
def logout(user: StaffUser = Depends(current_staff), db: Session = Depends(get_db)):
    user.token_version += 1
    add_access_event(db, "staff.logout", user)
    db.commit()
    return None


@router.post("/auth/refresh", response_model=TokenResponse)
def refresh_token(user: StaffUser = Depends(current_staff), db: Session = Depends(get_db)):
    token = create_access_token(user.id, user.role, user.hospital_id, user.token_version)
    add_access_event(db, "staff.token_refreshed", user)
    db.commit()
    return TokenResponse(access_token=token, expires_in=settings.access_token_minutes * 60)


@router.get("/admin/hospital", response_model=HospitalOut)
def get_admin_hospital(
    user: StaffUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    hospital = db.get(Hospital, user.hospital_id)
    if not hospital:
        raise HTTPException(status_code=404, detail="Организация не найдена")
    return hospital


@router.get("/admin/staff", response_model=list[StaffOut])
def list_staff(
    user: StaffUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    staff = list(db.scalars(
        select(StaffUser)
        .where(StaffUser.hospital_id == user.hospital_id)
        .order_by(StaffUser.login)
    ))
    add_access_event(db, "staff.list", user)
    db.commit()
    return staff


@router.post("/admin/staff", response_model=StaffOut, status_code=201)
def create_staff(
    data: StaffCreate,
    user: StaffUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if db.scalar(select(StaffUser).where(StaffUser.login == data.login)):
        raise HTTPException(status_code=409, detail="Такой логин уже существует")
    staff = StaffUser(
        hospital_id=user.hospital_id,
        login=data.login,
        password_hash=hash_password(data.password),
        role=data.role,
    )
    db.add(staff)
    db.flush()
    add_access_event(db, "staff.create", user)
    db.commit()
    db.refresh(staff)
    return staff


@router.put("/admin/staff/{staff_id}", response_model=StaffOut)
def update_staff(
    staff_id: str,
    data: StaffUpdate,
    user: StaffUser = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    staff = db.scalar(
        select(StaffUser).where(
            StaffUser.id == staff_id,
            StaffUser.hospital_id == user.hospital_id,
        )
    )
    if not staff:
        add_access_event(db, "staff.update_denied", user)
        db.commit()
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    changed = data.model_dump(exclude_unset=True)
    for field, value in changed.items():
        setattr(staff, field, value)
    if "is_active" in changed and not changed["is_active"]:
        staff.token_version += 1
    if "role" in changed:
        staff.token_version += 1
    add_access_event(db, "staff.update", user)
    db.commit()
    db.refresh(staff)
    return staff


@router.post("/auth/mfa/setup", response_model=MfaSetupOut)
def setup_mfa(
    user: StaffUser = Depends(current_staff),
    db: Session = Depends(get_db),
):
    secret = generate_mfa_secret()
    user.mfa_secret = secret
    add_access_event(db, "staff.mfa_setup", user)
    db.commit()
    return MfaSetupOut(
        secret=secret,
        message="Добавьте секрет в тестовый TOTP-приложение, затем подтвердите первым кодом.",
    )


@router.post("/auth/mfa/enable", status_code=204)
def enable_mfa(
    code: str = Query(min_length=6, max_length=6),
    user: StaffUser = Depends(current_staff),
    db: Session = Depends(get_db),
):
    if not user.mfa_secret or not verify_totp(user.mfa_secret, code):
        add_access_event(db, "staff.mfa_enable_denied", user)
        db.commit()
        raise HTTPException(status_code=401, detail="MFA-код недействителен")
    user.mfa_enabled = True
    user.token_version += 1
    add_access_event(db, "staff.mfa_enabled", user)
    db.commit()
    return None


@router.post("/auth/mfa/disable", status_code=204)
def disable_mfa(
    code: str = Query(min_length=6, max_length=6),
    user: StaffUser = Depends(current_staff),
    db: Session = Depends(get_db),
):
    if not user.mfa_enabled or not verify_totp(user.mfa_secret or "", code):
        add_access_event(db, "staff.mfa_disable_denied", user)
        db.commit()
        raise HTTPException(status_code=401, detail="MFA-код недействителен")
    user.mfa_enabled = False
    user.mfa_secret = None
    user.token_version += 1
    add_access_event(db, "staff.mfa_disabled", user)
    db.commit()
    return None


@router.post("/auth/password-reset/request")
def password_reset_request(
    data: PasswordResetRequest,
    db: Session = Depends(get_db),
):
    user = db.scalar(select(StaffUser).where(StaffUser.login == data.login))
    if user:
        code = f"{secrets.randbelow(1_000_000):06d}"
        user.password_reset_code_hash = hashlib.sha256(code.encode()).hexdigest()
        user.password_reset_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
        add_access_event(db, "staff.password_reset_requested", user)
    else:
        add_access_event(db, "staff.password_reset_requested")
    db.commit()
    if settings.environment.strip().casefold() not in {"prod", "production"} and user:
        return {"detail": "Демо-код восстановления создан", "code": code}
    return {"detail": "Если аккаунт существует, код восстановления был отправлен"}


@router.post("/auth/password-reset/confirm", status_code=204)
def password_reset_confirm(
    data: PasswordResetConfirm,
    db: Session = Depends(get_db),
):
    user = db.scalar(select(StaffUser).where(StaffUser.login == data.login))
    now = datetime.now(timezone.utc)
    code_hash = hashlib.sha256(data.code.encode()).hexdigest()
    if (
        not user
        or not user.password_reset_code_hash
        or not user.password_reset_expires_at
        or user.password_reset_expires_at.replace(tzinfo=timezone.utc) < now
        or not secrets.compare_digest(user.password_reset_code_hash, code_hash)
    ):
        add_access_event(db, "staff.password_reset_denied", user)
        db.commit()
        raise HTTPException(status_code=400, detail="Код недействителен или просрочен")
    user.password_hash = hash_password(data.new_password)
    user.password_reset_code_hash = None
    user.password_reset_expires_at = None
    user.token_version += 1
    add_access_event(db, "staff.password_reset", user)
    db.commit()
    return None
