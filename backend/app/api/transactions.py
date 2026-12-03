from decimal import ROUND_HALF_UP, Decimal
from typing import cast

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.catalog import Person
from app.models.transactions import (
    CreditItem,
    CreditSettlement,
    CreditSettlementAllocation,
    CreditSettlementItem,
    CreditWithdrawal,
    Customer,
    Sale,
    SaleAllocation,
    SaleItem,
)
from app.models.user import User
from app.schemas.transactions import (
    CreditItemResponse,
    CreditSettlementCreate,
    CreditSettlementLineResponse,
    CreditSettlementResponse,
    CreditSettlementSummary,
    CreditWithdrawalCreate,
    CreditWithdrawalResponse,
    CustomerCreate,
    CustomerResponse,
    PaymentDestination,
    PaymentMethod,
    SaleAllocationResponse,
    SaleCreate,
    SaleLineResponse,
    SaleResponse,
)
from app.services.transaction_service import (
    create_credit_withdrawal,
    create_sale,
    current_price,
    settle_credit,
)

router = APIRouter(tags=["Ventas y fiados"])


def _sale_response(db: Session, sale: Sale) -> SaleResponse:
    seller = db.get(Person, sale.seller_id)
    if seller is None:
        raise HTTPException(status_code=500, detail="No se encontró el vendedor de la venta")
    items = list(db.scalars(select(SaleItem).where(SaleItem.sale_id == sale.id)))
    allocations = list(db.scalars(select(SaleAllocation).where(SaleAllocation.sale_id == sale.id)))
    return SaleResponse(
        id=sale.id,
        customer_id=sale.customer_id,
        customer_name=sale.customer_name_snapshot,
        seller_id=sale.seller_id,
        seller_name=seller.name,
        operator_id=sale.operator_id,
        payment_method=cast(PaymentMethod, sale.payment_method),
        total=sale.total,
        occurred_at=sale.occurred_at,
        items=[
            SaleLineResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product_name_snapshot,
                owner_id=item.owner_id,
                owner_name=item.owner_name_snapshot,
                sale_unit=item.sale_unit_snapshot,
                quantity=item.quantity,
                unit_price=item.unit_price,
                total=item.total,
            )
            for item in items
        ],
        allocations=[
            SaleAllocationResponse(
                owner_id=item.owner_id,
                owner_name=item.owner_name_snapshot,
                amount=item.amount,
                destination_type=cast(PaymentDestination, item.destination_type),
                delivered_to_owner=item.delivered_to_owner,
            )
            for item in allocations
        ],
    )


def _credit_response(db: Session, withdrawal: CreditWithdrawal) -> CreditWithdrawalResponse:
    customer = db.get(Customer, withdrawal.customer_id)
    seller = db.get(Person, withdrawal.seller_id)
    if customer is None or seller is None:
        raise HTTPException(status_code=500, detail="No se encontraron datos del fiado")
    items = list(db.scalars(select(CreditItem).where(CreditItem.withdrawal_id == withdrawal.id)))
    response_items: list[CreditItemResponse] = []
    estimated_total = Decimal("0")
    has_unpriced_items = False
    for item in items:
        price = current_price(db, item.product_id)
        line_estimate = (
            (item.outstanding_quantity * price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if price is not None
            else None
        )
        if item.outstanding_quantity > 0 and line_estimate is None:
            has_unpriced_items = True
        if line_estimate is not None:
            estimated_total += line_estimate
        response_items.append(
            CreditItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product_name_snapshot,
                owner_id=item.owner_id,
                owner_name=item.owner_name_snapshot,
                sale_unit=item.sale_unit_snapshot,
                quantity=item.quantity,
                outstanding_quantity=item.outstanding_quantity,
                current_price=price,
                estimated_total=line_estimate,
            )
        )
    settlements = list(
        db.scalars(
            select(CreditSettlement)
            .where(CreditSettlement.withdrawal_id == withdrawal.id)
            .order_by(CreditSettlement.settled_at)
        )
    )
    return CreditWithdrawalResponse(
        id=withdrawal.id,
        customer_id=withdrawal.customer_id,
        customer_name=customer.name,
        seller_id=withdrawal.seller_id,
        seller_name=seller.name,
        operator_id=withdrawal.operator_id,
        occurred_at=withdrawal.occurred_at,
        note=withdrawal.note,
        items=response_items,
        estimated_total=None if has_unpriced_items else estimated_total,
        is_settled=all(item.outstanding_quantity == 0 for item in items),
        settlements=[
            CreditSettlementSummary.model_validate(
                {
                    "id": item.id,
                    "total": item.total,
                    "payment_method": item.payment_method,
                    "settled_at": item.settled_at,
                }
            )
            for item in settlements
        ],
    )


def _settlement_response(db: Session, settlement: CreditSettlement) -> CreditSettlementResponse:
    items = list(
        db.scalars(
            select(CreditSettlementItem).where(CreditSettlementItem.settlement_id == settlement.id)
        )
    )
    allocations = list(
        db.scalars(
            select(CreditSettlementAllocation).where(
                CreditSettlementAllocation.settlement_id == settlement.id
            )
        )
    )
    return CreditSettlementResponse(
        id=settlement.id,
        withdrawal_id=settlement.withdrawal_id,
        total=settlement.total,
        payment_method=cast(PaymentMethod, settlement.payment_method),
        settled_at=settlement.settled_at,
        items=[
            CreditSettlementLineResponse(
                credit_item_id=item.credit_item_id,
                product_name=item.product_name_snapshot,
                owner_id=item.owner_id,
                owner_name=item.owner_name_snapshot,
                sale_unit=item.sale_unit_snapshot,
                quantity=item.quantity,
                unit_price=item.unit_price,
                total=item.total,
            )
            for item in items
        ],
        allocations=[
            SaleAllocationResponse(
                owner_id=item.owner_id,
                owner_name=item.owner_name_snapshot,
                amount=item.amount,
                destination_type=cast(PaymentDestination, item.destination_type),
                delivered_to_owner=item.delivered_to_owner,
            )
            for item in allocations
        ],
    )


@router.get("/customers", response_model=list[CustomerResponse])
def list_customers(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[Customer]:
    return list(
        db.scalars(select(Customer).where(Customer.is_active.is_(True)).order_by(Customer.name))
    )


@router.post("/customers", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
def add_customer(
    payload: CustomerCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> Customer:
    customer = Customer(name=payload.name)
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


@router.post("/sales", response_model=SaleResponse, status_code=status.HTTP_201_CREATED)
def add_sale(
    payload: SaleCreate,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=8, max_length=100),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> SaleResponse:
    sale = create_sale(db, payload, actor, idempotency_key)
    return _sale_response(db, sale)


@router.get("/sales", response_model=list[SaleResponse])
def list_sales(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[SaleResponse]:
    sales = db.scalars(select(Sale).order_by(Sale.occurred_at.desc()).limit(500))
    return [_sale_response(db, sale) for sale in sales]


@router.post(
    "/credits",
    response_model=CreditWithdrawalResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_credit_withdrawal(
    payload: CreditWithdrawalCreate,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=8, max_length=100),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> CreditWithdrawalResponse:
    withdrawal = create_credit_withdrawal(db, payload, actor, idempotency_key)
    return _credit_response(db, withdrawal)


@router.get("/credits", response_model=list[CreditWithdrawalResponse])
def list_credits(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
) -> list[CreditWithdrawalResponse]:
    withdrawals = db.scalars(
        select(CreditWithdrawal).order_by(CreditWithdrawal.occurred_at.desc()).limit(500)
    )
    return [_credit_response(db, withdrawal) for withdrawal in withdrawals]


@router.post(
    "/credits/{withdrawal_id}/settlements",
    response_model=CreditSettlementResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_credit_settlement(
    withdrawal_id: str,
    payload: CreditSettlementCreate,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=8, max_length=100),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> CreditSettlementResponse:
    settlement = settle_credit(db, withdrawal_id, payload, actor, idempotency_key)
    return _settlement_response(db, settlement)
