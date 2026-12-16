"""Create the first organization and administrator for a local development instance."""
import getpass
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import Hospital, StaffUser
from app.core.security import hash_password

name = input("Название медицинской организации: ").strip()
login = input("Логин администратора: ").strip()
password = getpass.getpass("Пароль (не менее 12 символов): ")
if not name or len(login) < 3 or len(password) < 12:
    raise SystemExit("Ошибка: укажите название, логин от 3 символов и пароль от 12 символов.")
with SessionLocal() as db:
    if db.scalar(select(StaffUser).where(StaffUser.login == login)):
        raise SystemExit("Такой логин уже существует.")
    hospital = Hospital(name=name)
    db.add(hospital)
    db.flush()
    db.add(StaffUser(hospital_id=hospital.id, login=login, password_hash=hash_password(password), role="admin"))
    db.commit()
print("Администратор создан. Сохраните учётные данные в безопасном месте.")
