from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import current_staff, require_roles
from app.core.audit import add_access_event
from app.core.config import settings
from app.core.security import verify_password, create_access_token
from app.db.session import get_db
from app.models.entities import Patient, StaffUser
from app.schemas.contracts import LoginRequest, TokenResponse, PatientCreate, PatientOut, StaffOut

router = APIRouter(prefix="/api/v1")

@router.post("/auth/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(StaffUser).where(StaffUser.login == data.login))
    if not user or not user.is_active or not verify_password(data.password, user.password_hash):
        add_access_event(db, "staff.login_failed", user)
        db.commit()
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    token = create_access_token(user.id, user.role, user.hospital_id)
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
