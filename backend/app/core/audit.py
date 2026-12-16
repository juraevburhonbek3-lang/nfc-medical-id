from sqlalchemy.orm import Session

from app.models.entities import AccessLog, StaffUser


def add_access_event(
    db: Session,
    action: str,
    user: StaffUser | None = None,
    patient_id: str | None = None,
) -> None:
    db.add(
        AccessLog(
            staff_user_id=user.id if user else None,
            hospital_id=user.hospital_id if user else None,
            patient_id=patient_id,
            action=action,
        )
    )
