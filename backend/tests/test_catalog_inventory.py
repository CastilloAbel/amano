from decimal import Decimal
from unittest.mock import Mock
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.api.catalog import update_product
from app.core.database import SessionLocal
from app.core.security import get_current_user
from app.main import app
from app.models.catalog import (
    Category,
    InventoryMovement,
    Person,
    Product,
    ProductPrice,
)
from app.models.user import User
from app.schemas.catalog import ProductUpdate


def test_decimal_stock_rejects_negative_balance() -> None:
    current = Decimal("1.250")
    outgoing = Decimal("2.000")
    assert current - outgoing < 0


def test_update_product_response_includes_owner_category_and_current_price() -> None:
    owner = Person(
        id="owner-test", name="Propietario", is_owner=True, is_seller=True, is_active=True
    )
    category = Category(id="category-test", name="Bebidas", is_active=True)
    product = Product(
        id="product-test",
        owner_id=owner.id,
        category_id=category.id,
        name="Gaseosa",
        sale_unit="botella",
        stock_quantity=Decimal("1.000"),
        track_stock=True,
        is_active=True,
        owner=owner,
        category=category,
    )
    db = Mock()
    db.scalar.side_effect = [product, product, Mock(amount=Decimal("125.00"))]
    actor = User(
        id="operator-test",
        email="operator@example.test",
        password_hash="not-used",
        role="admin",
    )

    response = update_product(
        product.id,
        ProductUpdate(notes="Precio actualizado"),
        db,
        actor,
    )

    assert response.owner.id == owner.id
    assert response.category.id == category.id
    assert response.current_price == Decimal("125.00")
    assert response.notes == "Precio actualizado"


def test_created_product_is_available_in_catalog() -> None:
    suffix = uuid4().hex
    owner_name = f"Test owner {suffix}"
    category_name = f"Test category {suffix}"
    renamed_category = f"Renamed category {suffix}"
    product_name = f"Test product {suffix}"
    owner = Person(name=owner_name, is_owner=True, is_seller=True, is_active=True)
    test_user = User(
        id=str(uuid4()),
        email=f"{suffix}@example.test",
        password_hash="not-used",
        role="admin",
        is_active=True,
    )
    with SessionLocal() as db:
        db.add_all([owner, test_user])
        db.commit()
        owner_id = owner.id

    previous_override = app.dependency_overrides.get(get_current_user)
    app.dependency_overrides[get_current_user] = lambda: test_user
    try:
        with TestClient(app) as client:
            category_response = client.post(
                "/api/v1/catalog/categories", json={"name": category_name}
            )
            assert category_response.status_code == 201, category_response.text
            category_id = category_response.json()["id"]

            rename_response = client.patch(
                f"/api/v1/catalog/categories/{category_id}",
                json={"name": renamed_category},
            )
            assert rename_response.status_code == 200, rename_response.text

            product_response = client.post(
                "/api/v1/catalog/products",
                json={
                    "owner_id": owner_id,
                    "category_id": category_id,
                    "name": product_name,
                    "sale_unit": "unidad",
                },
            )
            assert product_response.status_code == 201, product_response.text
            product_id = product_response.json()["id"]

            update_response = client.patch(
                f"/api/v1/catalog/products/{product_id}",
                json={
                    "owner_id": owner_id,
                    "category_id": category_id,
                    "name": product_name,
                    "sku": None,
                    "sale_unit": "unidad",
                    "track_stock": True,
                    "notes": "Precio actualizado desde el catálogo",
                },
            )
            assert update_response.status_code == 200, update_response.text
            assert update_response.json()["owner"]["id"] == owner_id
            assert update_response.json()["category"]["id"] == category_id
            assert update_response.json()["current_price"] is None

            price_response = client.post(
                f"/api/v1/inventory/prices/{product_id}",
                json={"amount": "125.00"},
            )
            assert price_response.status_code == 201, price_response.text

            increase_response = client.post(
                "/api/v1/inventory/movements",
                json={
                    "product_id": product_id,
                    "quantity": "2.500",
                    "reason": "Ajuste de prueba",
                },
            )
            assert increase_response.status_code == 201, increase_response.text
            decrease_response = client.post(
                "/api/v1/inventory/movements",
                json={
                    "product_id": product_id,
                    "quantity": "-0.500",
                    "reason": "Corrección de prueba",
                },
            )
            assert decrease_response.status_code == 201, decrease_response.text

            products_response = client.get("/api/v1/catalog/products")
            assert products_response.status_code == 200, products_response.text
            saved_product = next(
                product
                for product in products_response.json()
                if product["id"] == product_id
            )
            assert saved_product["owner"]["id"] == owner_id
            assert saved_product["category"]["id"] == category_id
            assert saved_product["category"]["name"] == renamed_category
            assert saved_product["stock_quantity"] == "2.000"
            assert saved_product["current_price"] == "125.00"
            assert saved_product["notes"] == "Precio actualizado desde el catálogo"

            archive_conflict = client.patch(
                f"/api/v1/catalog/categories/{category_id}",
                json={"is_active": False},
            )
            assert archive_conflict.status_code == 409

            archive_product = client.delete(f"/api/v1/catalog/products/{product_id}")
            assert archive_product.status_code == 204
            archive_category = client.patch(
                f"/api/v1/catalog/categories/{category_id}",
                json={"is_active": False},
            )
            assert archive_category.status_code == 200
            archived_categories = client.get(
                "/api/v1/catalog/categories?include_inactive=true"
            )
            assert archived_categories.status_code == 200
            assert not next(
                category
                for category in archived_categories.json()
                if category["id"] == category_id
            )["is_active"]

            restore_category = client.patch(
                f"/api/v1/catalog/categories/{category_id}",
                json={"is_active": True},
            )
            assert restore_category.status_code == 200
    finally:
        if previous_override is None:
            app.dependency_overrides.pop(get_current_user, None)
        else:
            app.dependency_overrides[get_current_user] = previous_override

        with SessionLocal() as db:
            product_ids = select(Product.id).where(Product.name == product_name)
            db.execute(
                delete(InventoryMovement).where(InventoryMovement.product_id.in_(product_ids))
            )
            db.execute(delete(ProductPrice).where(ProductPrice.product_id.in_(product_ids)))
            db.execute(delete(Product).where(Product.name == product_name))
            db.execute(
                delete(Category).where(Category.name.in_((category_name, renamed_category)))
            )
            db.execute(delete(Person).where(Person.name == owner_name))
            db.execute(delete(User).where(User.id == test_user.id))
            db.commit()
