from datetime import date
from pydantic import BaseModel, ConfigDict, Field

class LoginRequest(BaseModel):
    login: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    mfa_code: str | None = Field(default=None, min_length=6, max_length=6)

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int

class PatientCreate(BaseModel):
    family_name: str = Field(min_length=1, max_length=120)
    given_name: str = Field(min_length=1, max_length=120)
    middle_name: str | None = Field(default=None, max_length=120)
    birth_date: date | None = None
    sex: str | None = Field(default=None, max_length=24)
    external_patient_id: str | None = Field(default=None, max_length=100)

class PatientOut(BaseModel):
    id: str
    family_name: str
    given_name: str
    middle_name: str | None
    birth_date: date | None
    sex: str | None
    model_config = ConfigDict(from_attributes=True)

class PatientUpdate(BaseModel):
    family_name: str | None = Field(default=None, min_length=1, max_length=120)
    given_name: str | None = Field(default=None, min_length=1, max_length=120)
    middle_name: str | None = Field(default=None, max_length=120)
    birth_date: date | None = None
    sex: str | None = Field(default=None, max_length=24)
    external_patient_id: str | None = Field(default=None, max_length=100)

class StaffOut(BaseModel):
    id: str
    login: str
    role: str
    hospital_id: str
    model_config = ConfigDict(from_attributes=True)

class StaffCreate(BaseModel):
    login: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=12, max_length=128)
    role: str = Field(pattern="^(receptionist|doctor|viewer|admin)$")

class StaffUpdate(BaseModel):
    role: str | None = Field(default=None, pattern="^(receptionist|doctor|viewer|admin)$")
    is_active: bool | None = None

class HospitalOut(BaseModel):
    id: str
    name: str
    region_code: str | None
    model_config = ConfigDict(from_attributes=True)

class MfaSetupOut(BaseModel):
    secret: str
    message: str

class PasswordResetRequest(BaseModel):
    login: str = Field(min_length=3, max_length=120)

class PasswordResetConfirm(BaseModel):
    login: str = Field(min_length=3, max_length=120)
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=12, max_length=128)
