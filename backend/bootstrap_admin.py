from app.core.bootstrap import bootstrap_admin
from app.core.database import SessionLocal


def main() -> None:
    with SessionLocal() as db:
        created = bootstrap_admin(db)
    message = (
        "Administrador creado."
        if created
        else "No se creó un administrador: ya existe o faltan variables."
    )
    print(message)


if __name__ == "__main__":
    main()
