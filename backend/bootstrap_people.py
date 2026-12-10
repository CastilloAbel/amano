from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.catalog import Person


def main() -> None:
    with SessionLocal() as db:
        for name in ("Abel", "Mirna", "Gabi"):
            existing = db.scalar(select(Person).where(Person.name == name))
            if existing is None:
                db.add(Person(name=name, is_owner=True, is_seller=True, is_active=True))
        db.commit()
    print("Personas Abel, Mirna y Gabi verificadas.")


if __name__ == "__main__":
    main()
