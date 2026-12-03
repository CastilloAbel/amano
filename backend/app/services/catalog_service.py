from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.catalog import Category, Person, Product, ProductPrice
from app.models.user import User

SALE_UNITS = {"unidad", "kg", "litro", "botella", "lata", "pack"}


def latest_price(db: Session, product_id: str) -> Decimal | None:
    price = db.scalar(
        select(ProductPrice)
        .where(ProductPrice.product_id == product_id)
        .order_by(ProductPrice.effective_at.desc(), ProductPrice.id.desc())
    )
    return price.amount if price is not None else None


def require_owner(db: Session, owner_id: str) -> Person:
    owner = db.scalar(select(Person).where(Person.id == owner_id, Person.is_active.is_(True)))
    if owner is None or not owner.is_owner:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Propietario no válido"
        )
    return owner


def require_category(db: Session, category_id: str) -> Category:
    category = db.scalar(
        select(Category).where(Category.id == category_id, Category.is_active.is_(True))
    )
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Categoría no válida"
        )
    return category


def update_category(db: Session, category_id: str, payload: object) -> Category:
    from app.schemas.catalog import CategoryUpdate

    if not isinstance(payload, CategoryUpdate):
        raise TypeError("Se esperaba CategoryUpdate")

    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada")

    if payload.name is not None:
        name = payload.name.strip()
        existing = db.scalar(
            select(Category).where(Category.name == name, Category.id != category_id)
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Ya existe esa categoría"
            )
        category.name = name

    if payload.is_active is False and category.is_active:
        active_product = db.scalar(
            select(Product.id)
            .where(Product.category_id == category_id, Product.is_active.is_(True))
            .limit(1)
        )
        if active_product is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No se puede archivar una categoría con productos activos",
            )

    if payload.is_active is not None:
        category.is_active = payload.is_active
    db.commit()
    db.refresh(category)
    return category


def create_product(db: Session, payload: object, actor: User) -> Product:
    from app.schemas.catalog import ProductCreate

    if not isinstance(payload, ProductCreate):
        raise TypeError("Se esperaba ProductCreate")
    if payload.sale_unit not in SALE_UNITS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unidad de venta no válida"
        )

    require_owner(db, payload.owner_id)
    require_category(db, payload.category_id)
    if payload.sku:
        existing = db.scalar(select(Product).where(Product.sku == payload.sku))
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Ya existe un producto con ese código"
            )

    product = Product(
        owner_id=payload.owner_id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        sku=payload.sku.strip() if payload.sku else None,
        sale_unit=payload.sale_unit,
        stock_quantity=Decimal("0"),
        track_stock=payload.track_stock,
        is_active=True,
        notes=payload.notes,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    _ = product.owner
    _ = product.category
    return product
