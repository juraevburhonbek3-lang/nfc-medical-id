# Backend — development API

This FastAPI prototype provides staff login, role checks and a small set of patient endpoints. It is not a production medical information system and must only be used with synthetic data.

## Local setup (SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env
# Replace SECRET_KEY with a random value of at least 32 bytes.
alembic upgrade head
python create_admin.py
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for the API documentation. Serve `frontend/` from `http://localhost:8765` or `http://localhost:5500`; their local origins are included in development CORS defaults. The Reception page's separate Backend API panel verifies `/health` before sending credentials, then uses this API for login, patient search, and demographic profile view. It keeps the bearer token in memory only. Other frontend demo forms remain separate and continue to use browser localStorage. The development default secret is accepted only outside production. Production startup fails for a placeholder/short secret, SQLite, wildcard CORS, or non-HTTPS CORS origins; use an externally managed secret and database there.

The backend also provides tenant-scoped patient create/update/delete operations, admin-only same-hospital staff management, access-token refresh/revoke operations, TOTP MFA setup/enable/disable, and a development-demo password reset flow. MFA reset delivery to email/SMS is not integrated; the development reset code is returned only in non-production environments. Real medical records, offline synchronization, and external identity-provider integrations are not implemented.

## PostgreSQL option

Set a unique `POSTGRES_PASSWORD` in `backend/.env`, then set `DATABASE_URL` to use the same password:

```text
postgresql+psycopg://nfc_app:<password>@localhost:5432/nfc_medical_id
```

Start the database from `backend/` with `docker compose up -d db`. Compose requires the password and binds PostgreSQL to `127.0.0.1` only. Then run `alembic upgrade head`, create the first staff account with `python create_admin.py`, and start the API.

## Schema and legacy records

Use `alembic upgrade head` before starting the API, including on an existing development database. The migration adds a nullable hospital owner to patients and scopes external patient identifiers per hospital. Existing patient rows are retained but are deliberately left unassigned and therefore hidden from the API until an authorized operator maps them to the correct hospital. The migration never guesses ownership or rewrites patient data. Review and back up existing data before any manual assignment.

`create_all` is not run automatically at startup. Schema changes must go through reviewed Alembic migrations.
These migrations are intentionally forward-only: downgrading could discard hospital ownership or affect pre-existing tables.

## API outline

- `POST /api/v1/auth/login` issues a short-lived bearer token.
- `GET /api/v1/auth/me` returns the authenticated staff profile.
- `GET /api/v1/patients` searches only patients belonging to the authenticated staff member's hospital.
- `GET /api/v1/patients/{id}` returns only an in-hospital patient; missing and out-of-hospital IDs both return 404.
- `POST /api/v1/patients` is restricted to receptionist, doctor, or admin roles and assigns the staff member's hospital server-side.

For a fresh local database, sign in with the account created by `create_admin.py`, then create an explicitly synthetic record through `/docs` (`POST /api/v1/patients`) if the organization has no patients yet. Example body: `{"family_name":"Demo","given_name":"Patient"}`. The frontend API panel can then find and view that demographic record.

The audit log records authentication outcomes, denied access, searches, patient creation, and patient views. It does not record submitted passwords, bearer tokens, patient demographics, or request bodies.

## Not production-ready

This is a development foundation, not a certified or legally reviewed medical information system. It does not include MFA, login throttling/lockout, token revocation, per-patient consent and purpose policy, medical-record endpoints, immutable remote audit storage, a secrets manager, or formal security testing. The API-connected panel handles only staff login and patient demographics; the rest of the browser UI remains an independent localStorage demo with no authentication. localStorage is unencrypted and must not contain real or confidential information. NFC and offline operation are simulated/documented only, with no verified hardware or protocol. Do not enter real personal or medical data.

Before any real deployment, complete threat modeling, legal and security reviews, operational hardening, MFA and session lifecycle, backup/retention controls, independent testing, and integration with validated healthcare systems and NFC hardware. No regulatory compliance or certification is claimed.
