from datetime import timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.catalog import InventoryMovement, Product, ProductPrice, Purchase
from app.models.user import User
from app.schemas.catalog import (
    InventoryMovementCreate,
    InventoryMovementResponse,
    ProductPriceCreate,
    PurchaseCreate,
)
from app.services.inventory_service import adjust_stock, create_purchase

router = APIRouter(prefix="/inventory", tags=["Inventario"])


@router.post("/prices/{product_id}", status_code=status.HTTP_201_CREATED)
def set_price(
    product_id: str,
    payload: ProductPriceCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict[str, str | Decimal]:
    product = db.scalar(select(Product).where(Product.id == product_id).with_for_update())
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    effective_at = db.scalar(select(func.clock_timestamp()))
    if effective_at is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="No se pudo determinar la fecha del nuevo precio",
        )
    latest_effective_at = db.scalar(
        select(ProductPrice.effective_at)
        .where(ProductPrice.product_id == product_id)
        .order_by(ProductPrice.effective_at.desc())
        .limit(1)
    )
    if latest_effective_at is not None and effective_at <= latest_effective_at:
        effective_at = latest_effective_at + timedelta(microseconds=1)
    price = ProductPrice(
        product_id=product_id,
        amount=payload.amount,
        effective_at=effective_at,
        created_by_id=actor.id,
    )
    db.add(price)
    db.commit()
    db.refresh(price)
    return {"id": price.id, "amount": price.amount}


@router.post(
    "/movements", response_model=InventoryMovementResponse, status_code=status.HTTP_201_CREATED
)
def create_movement(
    payload: InventoryMovementCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> InventoryMovement:
    movement = adjust_stock(
        db,
        payload.product_id,
        payload.quantity,
        payload.reason,
        actor,
        payload.note,
        source_type="manual_adjustment",
    )
    db.commit()
    db.refresh(movement)
    return movement


@router.get("/movements", response_model=list[InventoryMovementResponse])
def list_movements(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[InventoryMovement]:
    return list(
        db.scalars(
            select(InventoryMovement).order_by(InventoryMovement.occurred_at.desc()).limit(500)
        )
    )


@router.post("/purchases", status_code=status.HTTP_201_CREATED)
def add_purchase(
    payload: PurchaseCreate, db: Session = Depends(get_db), actor: User = Depends(get_current_user)
) -> dict[str, str]:
    purchase = create_purchase(db, payload, actor)
    return {"id": purchase.id}


@router.get("/purchases")
def list_purchases(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[dict[str, str | None]]:
    purchases = list(db.scalars(select(Purchase).order_by(Purchase.purchased_at.desc()).limit(500)))
    return [
        {
            "id": purchase.id,
            "supplier": purchase.supplier,
            "purchased_at": purchase.purchased_at.isoformat(),
        }
        for purchase in purchases
    ]
