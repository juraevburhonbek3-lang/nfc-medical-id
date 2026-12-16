from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.core.audit import add_access_event
from app.db.session import get_db
from app.models.entities import StaffUser
from app.core.security import decode_access_token

bearer = HTTPBearer(auto_error=False)

def current_staff(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> StaffUser:
    if not credentials:
        add_access_event(db, "auth.rejected")
        db.commit()
        raise HTTPException(status_code=401, detail="Требуется авторизация")
    try: payload = decode_access_token(credentials.credentials)
    except ValueError:
        add_access_event(db, "auth.rejected")
        db.commit()
        raise HTTPException(status_code=401, detail="Недействительный или просроченный токен")
    user = db.get(StaffUser, payload.get("sub"))
    if not user or not user.is_active:
        add_access_event(db, "auth.rejected", user)
        db.commit()
        raise HTTPException(status_code=401, detail="Учётная запись недоступна")
    if payload.get("token_version") != user.token_version:
        add_access_event(db, "auth.revoked_token", user)
        db.commit()
        raise HTTPException(status_code=401, detail="Сеанс был отозван")
    return user

def require_roles(*roles: str):
    def checker(user: StaffUser = Depends(current_staff), db: Session = Depends(get_db)):
        if user.role not in roles:
            add_access_event(db, "authorization.denied", user)
            db.commit()
            raise HTTPException(status_code=403, detail="Недостаточно прав")
        return user
    return checker
