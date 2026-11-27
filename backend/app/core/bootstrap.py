from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.user import User


def bootstrap_admin(db: Session) -> bool:
    if not settings.admin_email or not settings.admin_password:
        return False

    email = settings.admin_email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        return False

    db.add(
        User(
            email=email,
            password_hash=hash_password(settings.admin_password),
            role="admin",
            is_active=True,
        )
    )
    db.commit()
    return True
