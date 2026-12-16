CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE hospitals (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, region_code TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE patients (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), external_patient_id TEXT UNIQUE, family_name TEXT NOT NULL, given_name TEXT NOT NULL, middle_name TEXT, birth_date DATE, sex TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE staff_users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), hospital_id UUID NOT NULL REFERENCES hospitals(id), login TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('receptionist','doctor','admin')), is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE nfc_cards (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), card_reference TEXT NOT NULL UNIQUE, card_status TEXT NOT NULL CHECK (card_status IN ('pending','active','blocked','replaced')), key_version INTEGER NOT NULL, issued_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ);
CREATE TABLE medical_records (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), hospital_id UUID NOT NULL REFERENCES hospitals(id), author_id UUID REFERENCES staff_users(id), record_type TEXT NOT NULL, fhir_resource_type TEXT, fhir_resource JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE blood_tests (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), collected_at TIMESTAMPTZ NOT NULL, hemoglobin_g_l NUMERIC(6,2), erythrocytes_10_12_l NUMERIC(6,3), leukocytes_10_9_l NUMERIC(6,2), platelets_10_9_l NUMERIC(6,2), source_record_id UUID REFERENCES medical_records(id));
CREATE TABLE diagnoses (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), code_system TEXT, code TEXT, display TEXT NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE allergies (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), substance TEXT NOT NULL, reaction TEXT, severity TEXT, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE appointments (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), patient_id UUID NOT NULL REFERENCES patients(id), hospital_id UUID NOT NULL REFERENCES hospitals(id), practitioner_id UUID REFERENCES staff_users(id), starts_at TIMESTAMPTZ NOT NULL, status TEXT NOT NULL DEFAULT 'booked');
CREATE TABLE access_logs (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), staff_user_id UUID REFERENCES staff_users(id), patient_id UUID REFERENCES patients(id), hospital_id UUID REFERENCES hospitals(id), action TEXT NOT NULL, purpose TEXT, device_id TEXT, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(), metadata JSONB NOT NULL DEFAULT '{}'::jsonb);
CREATE INDEX idx_records_patient_created ON medical_records(patient_id, created_at DESC);
CREATE INDEX idx_blood_tests_patient_date ON blood_tests(patient_id, collected_at DESC);
CREATE INDEX idx_access_logs_patient_date ON access_logs(patient_id, occurred_at DESC);


-- История перенесённых и текущих заболеваний пациента.
CREATE TABLE disease_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id),
    condition_name TEXT NOT NULL,
    condition_type TEXT,
    diagnosed_on DATE,
    resolved_on DATE,
    clinical_status TEXT NOT NULL CHECK (clinical_status IN ('recovered','ongoing','chronic','unknown')),
    treatment_summary TEXT,
    organization_name TEXT,
    information_source TEXT NOT NULL CHECK (information_source IN ('medical_document','doctor_entered','patient_reported')),
    notes TEXT,
    recorded_by UUID REFERENCES staff_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (resolved_on IS NULL OR diagnosed_on IS NULL OR resolved_on >= diagnosed_on)
);
CREATE INDEX idx_disease_history_patient_date ON disease_history(patient_id, diagnosed_on DESC);


-- История вакцинации пациента (проект схемы; серверная интеграция ещё не подключена)
CREATE TABLE vaccine_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id),
  vaccine_name TEXT NOT NULL,
  vaccination_date DATE NOT NULL,
  dose_label TEXT,
  next_due_date DATE,
  manufacturer TEXT,
  batch_number TEXT,
  medical_organization TEXT,
  status TEXT NOT NULL CHECK (status IN ('done','planned','deferred','refusal')),
  notes TEXT,
  source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_vaccine_records_patient_date ON vaccine_records(patient_id, vaccination_date DESC);
