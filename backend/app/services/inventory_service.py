from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.catalog import InventoryMovement, Product, Purchase, PurchaseItem
from app.models.user import User


def adjust_stock(
    db: Session,
    product_id: str,
    quantity: Decimal,
    reason: str,
    actor: User,
    note: str | None = None,
    source_type: str = "adjustment",
    source_id: str | None = None,
    occurred_at: datetime | None = None,
) -> InventoryMovement:
    product = db.get(Product, product_id)
    if product is None or not product.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    if not product.track_stock:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="El producto no registra stock"
        )

    new_balance = product.stock_quantity + quantity
    if new_balance < 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Stock insuficiente")

    product.stock_quantity = new_balance
    movement = InventoryMovement(
        product_id=product.id,
        quantity=quantity,
        balance_after=new_balance,
        reason=reason,
        source_type=source_type,
        source_id=source_id,
        actor_id=actor.id,
        occurred_at=occurred_at or datetime.now(UTC),
        note=note,
    )
    db.add(movement)
    db.flush()
    return movement


def create_purchase(db: Session, payload: object, actor: User) -> Purchase:
    from app.schemas.catalog import PurchaseCreate

    if not isinstance(payload, PurchaseCreate):
        raise TypeError("Se esperaba PurchaseCreate")

    purchase = Purchase(
        supplier=payload.supplier.strip() if payload.supplier else None,
        purchased_at=payload.purchased_at or datetime.now(UTC),
        actor_id=actor.id,
        note=payload.note,
    )
    db.add(purchase)
    db.flush()

    for item in payload.items:
        product = db.get(Product, item.product_id)
        if product is None or not product.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado"
            )
        db.add(
            PurchaseItem(
                purchase_id=purchase.id,
                product_id=item.product_id,
                quantity=item.quantity,
                acquisition_cost=item.acquisition_cost,
            )
        )
        adjust_stock(
            db,
            item.product_id,
            item.quantity,
            reason="purchase",
            actor=actor,
            source_type="purchase",
            source_id=purchase.id,
            occurred_at=purchase.purchased_at,
        )

    db.commit()
    db.refresh(purchase)
    return purchase
