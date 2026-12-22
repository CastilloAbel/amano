from collections.abc import Generator
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.main import app
from app.models.catalog import Category, Person, Product, ProductPrice
from app.models.transactions import Customer
from app.models.user import User

type TransactionClient = tuple[TestClient, Session, User, Person, Person, Product, Customer]


@pytest.fixture
def transaction_client() -> Generator[TransactionClient, None, None]:
    from app.core.config import settings

    test_engine = create_engine(settings.database_url, pool_pre_ping=True)
    connection = test_engine.connect()
    outer_transaction = connection.begin()
    db = Session(bind=connection, join_transaction_mode="create_savepoint")

    actor = User(
        id=str(uuid4()),
        email=f"transactions-{uuid4()}@example.test",
        password_hash="not-used",
        role="admin",
    )
    owner_a = Person(name=f"Owner A {uuid4()}")
    owner_b = Person(name=f"Owner B {uuid4()}")
    category = Category(name=f"Transactions {uuid4()}")
    db.add_all([actor, owner_a, owner_b, category])
    db.flush()
    product = Product(
        owner_id=owner_a.id,
        category_id=category.id,
        name="Producto de prueba",
        sale_unit="unidad",
        stock_quantity=Decimal("10"),
        track_stock=True,
    )
    second_product = Product(
        owner_id=owner_b.id,
        category_id=category.id,
        name="Otro producto de prueba",
        sale_unit="kg",
        stock_quantity=Decimal("10"),
        track_stock=True,
    )
    db.add_all([product, second_product])
    db.flush()
    db.add_all(
        [
            ProductPrice(product_id=product.id, amount=100, created_by_id=actor.id),
            ProductPrice(product_id=second_product.id, amount=200, created_by_id=actor.id),
        ]
    )
    customer = Customer(name=f"Cliente de prueba {uuid4()}")
    db.add(customer)
    db.commit()

    def override_db() -> Generator[Session, None, None]:
        with Session(bind=connection, join_transaction_mode="create_savepoint") as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user] = lambda: actor
    client = TestClient(app)
    try:
        yield client, db, actor, owner_a, owner_b, product, customer
    finally:
        client.close()
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
        db.close()
        outer_transaction.rollback()
        connection.close()
        test_engine.dispose()


def test_paid_sale_unknown_customer_allocates_by_owner_and_is_idempotent(
    transaction_client: TransactionClient,
) -> None:
    client, db, _, owner_a, owner_b, product_a, _ = transaction_client
    product_b = db.query(Product).filter(Product.owner_id == owner_b.id).one()
    request = {
        "seller_id": owner_a.id,
        "customer_id": None,
        "payment_method": "efectivo",
        "items": [
            {"product_id": product_a.id, "quantity": "2"},
            {"product_id": product_b.id, "quantity": "1.5"},
        ],
        "owner_destinations": [
            {"owner_id": owner_a.id, "destination_type": "cash_register"},
            {"owner_id": owner_b.id, "destination_type": "owner_account"},
        ],
    }

    first = client.post(
        "/api/v1/sales",
        json=request,
        headers={"Idempotency-Key": "sale-test-0001"},
    )
    replay = client.post(
        "/api/v1/sales",
        json=request,
        headers={"Idempotency-Key": "sale-test-0001"},
    )
    unknown_credit = client.post(
        "/api/v1/credits",
        json={
            "customer_id": "cliente-desconocido",
            "seller_id": owner_a.id,
            "items": [{"product_id": product_a.id, "quantity": "1"}],
        },
        headers={"Idempotency-Key": "credit-unknown-0001"},
    )

    assert first.status_code == 201
    assert replay.status_code == 201
    assert unknown_credit.status_code == 404
    assert first.json()["id"] == replay.json()["id"]
    assert first.json()["customer_name"] == "Cliente desconocido"
    assert first.json()["total"] == "500.00"
    assert {
        item["product_id"]: item["unit_price"] for item in first.json()["items"]
    } == {product_a.id: "100.00", product_b.id: "200.00"}
    assert {item["owner_id"]: item["amount"] for item in first.json()["allocations"]} == {
        owner_a.id: "200.00",
        owner_b.id: "300.00",
    }
    db.refresh(product_a)
    db.refresh(product_b)
    assert str(product_a.stock_quantity) == "8.000"
    assert str(product_b.stock_quantity) == "8.500"


def test_credit_withdrawal_and_current_price_settlement_do_not_decrease_stock_twice(
    transaction_client: TransactionClient,
) -> None:
    client, db, _, owner_a, _, product, customer = transaction_client
    withdrawal = client.post(
        "/api/v1/credits",
        json={
            "customer_id": customer.id,
            "seller_id": owner_a.id,
            "items": [{"product_id": product.id, "quantity": "2"}],
        },
        headers={"Idempotency-Key": "credit-test-0001"},
    )
    assert withdrawal.status_code == 201
    assert withdrawal.json()["estimated_total"] == "200.00"

    unsupported_method = client.post(
        f"/api/v1/credits/{withdrawal.json()['id']}/settlements",
        json={
            "payment_method": "otro",
            "items": [
                {
                    "credit_item_id": withdrawal.json()["items"][0]["id"],
                    "expected_unit_price": "100",
                }
            ],
            "owner_destinations": [
                {"owner_id": owner_a.id, "destination_type": "cash_register"}
            ],
        },
        headers={"Idempotency-Key": "settlement-test-unsupported"},
    )
    assert unsupported_method.status_code == 422

    price_change = client.post(
        f"/api/v1/inventory/prices/{product.id}",
        json={"amount": "125"},
    )
    assert price_change.status_code == 201
    stale_confirmation = client.post(
        f"/api/v1/credits/{withdrawal.json()['id']}/settlements",
        json={
            "payment_method": "transferencia",
            "items": [
                {
                    "credit_item_id": withdrawal.json()["items"][0]["id"],
                    "expected_unit_price": "100",
                }
            ],
            "owner_destinations": [{"owner_id": owner_a.id, "destination_type": "owner_account"}],
        },
        headers={"Idempotency-Key": "settlement-test-old"},
    )
    assert stale_confirmation.status_code == 409

    confirmation = {
        "payment_method": "transferencia",
        "items": [
            {
                "credit_item_id": withdrawal.json()["items"][0]["id"],
                "expected_unit_price": "125",
            }
        ],
        "owner_destinations": [{"owner_id": owner_a.id, "destination_type": "owner_account"}],
    }
    headers = {"Idempotency-Key": "settlement-test-0001"}
    settled = client.post(
        f"/api/v1/credits/{withdrawal.json()['id']}/settlements",
        json=confirmation,
        headers=headers,
    )
    replay = client.post(
        f"/api/v1/credits/{withdrawal.json()['id']}/settlements",
        json=confirmation,
        headers=headers,
    )
    assert settled.status_code == 201
    assert replay.status_code == 201
    assert settled.json()["id"] == replay.json()["id"]
    assert settled.json()["total"] == "250.00"
    db.refresh(product)
    assert str(product.stock_quantity) == "8.000"


def test_sale_with_insufficient_stock_is_rejected_without_persisting(
    transaction_client: TransactionClient,
) -> None:
    client, db, _, owner_a, _, product, _ = transaction_client
    response = client.post(
        "/api/v1/sales",
        json={
            "seller_id": owner_a.id,
            "payment_method": "efectivo",
            "items": [{"product_id": product.id, "quantity": "11"}],
            "owner_destinations": [
                {"owner_id": owner_a.id, "destination_type": "cash_register"}
            ],
        },
        headers={"Idempotency-Key": "sale-stock-0001"},
    )

    assert response.status_code == 409
    db.refresh(product)
    assert str(product.stock_quantity) == "10.000"
