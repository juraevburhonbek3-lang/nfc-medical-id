from datetime import date
from pydantic import BaseModel, ConfigDict, Field

class LoginRequest(BaseModel):
    login: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)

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

class StaffOut(BaseModel):
    id: str
    login: str
    role: str
    hospital_id: str
    model_config = ConfigDict(from_attributes=True)
