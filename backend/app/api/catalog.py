from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.catalog import Category, Person, Product
from app.models.user import User
from app.schemas.catalog import (
    CategoryCreate,
    CategoryResponse,
    CategoryUpdate,
    PersonCreate,
    PersonResponse,
    ProductCreate,
    ProductResponse,
    ProductUpdate,
)
from app.services.catalog_service import create_product, latest_price, update_category

router = APIRouter(prefix="/catalog", tags=["Catálogo"])


@router.get("/people", response_model=list[PersonResponse])
def list_people(db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> list[Person]:
    return list(db.scalars(select(Person).where(Person.is_active.is_(True)).order_by(Person.name)))


@router.post("/people", response_model=PersonResponse, status_code=status.HTTP_201_CREATED)
def create_person(
    payload: PersonCreate, db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> Person:
    existing = db.scalar(select(Person).where(Person.name == payload.name.strip()))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ya existe esa persona")
    person = Person(
        name=payload.name.strip(), is_owner=payload.is_owner, is_seller=payload.is_seller
    )
    db.add(person)
    db.commit()
    db.refresh(person)
    return person


@router.get("/categories", response_model=list[CategoryResponse])
def list_categories(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[Category]:
    statement = select(Category).order_by(Category.name)
    if not include_inactive:
        statement = statement.where(Category.is_active.is_(True))
    return list(db.scalars(statement))


@router.post("/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate, db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> Category:
    existing = db.scalar(select(Category).where(Category.name == payload.name.strip()))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ya existe esa categoría")
    category = Category(name=payload.name.strip())
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.patch("/categories/{category_id}", response_model=CategoryResponse)
def edit_category(
    category_id: str,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> Category:
    return update_category(db, category_id, payload)


@router.get("/products", response_model=list[ProductResponse])
def list_products(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[ProductResponse]:
    products = list(
        db.scalars(
            select(Product)
            .options(selectinload(Product.owner), selectinload(Product.category))
            .where(Product.is_active.is_(True))
            .order_by(Product.name)
        )
    )
    return [
        ProductResponse.model_validate(product).model_copy(
            update={"current_price": latest_price(db, product.id)}
        )
        for product in products
    ]


@router.post("/products", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def add_product(
    payload: ProductCreate, db: Session = Depends(get_db), actor: User = Depends(get_current_user)
) -> ProductResponse:
    product = create_product(db, payload, actor)
    return ProductResponse.model_validate({**product.__dict__, "current_price": None})


@router.patch("/products/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: str,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ProductResponse:
    product = db.scalar(
        select(Product)
        .options(selectinload(Product.owner), selectinload(Product.category))
        .where(Product.id == product_id)
    )
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)
    db.commit()
    updated_product = db.scalar(
        select(Product)
        .options(selectinload(Product.owner), selectinload(Product.category))
        .where(Product.id == product_id)
    )
    if updated_product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    return ProductResponse.model_validate(updated_product).model_copy(
        update={"current_price": latest_price(db, updated_product.id)}
    )


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_product(
    product_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> None:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    product.is_active = False
    db.commit()
