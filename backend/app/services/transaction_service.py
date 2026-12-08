import hashlib
import json
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Protocol
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.catalog import InventoryMovement, Person, Product, ProductPrice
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
from app.schemas.transactions import CreditSettlementCreate, CreditWithdrawalCreate, SaleCreate

CENT = Decimal("0.01")


class IdempotentRecord(Protocol):
    idempotency_key: str
    request_hash: str


def _request_hash(payload: Any) -> str:
    encoded = json.dumps(payload.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode()).hexdigest()


def _validate_existing(record: IdempotentRecord | None, payload_hash: str) -> None:
    if record is None:
        return
    if record.request_hash != payload_hash:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La clave de idempotencia ya se utilizó con otros datos",
        )


def _existing_sale(db: Session, key: str, payload_hash: str) -> Sale | None:
    record = db.scalar(select(Sale).where(Sale.idempotency_key == key))
    _validate_existing(record, payload_hash)
    return record


def _existing_withdrawal(db: Session, key: str, payload_hash: str) -> CreditWithdrawal | None:
    record = db.scalar(select(CreditWithdrawal).where(CreditWithdrawal.idempotency_key == key))
    _validate_existing(record, payload_hash)
    return record


def _existing_settlement(db: Session, key: str, payload_hash: str) -> CreditSettlement | None:
    record = db.scalar(select(CreditSettlement).where(CreditSettlement.idempotency_key == key))
    _validate_existing(record, payload_hash)
    return record


def _seller(db: Session, seller_id: str) -> Person:
    person = db.get(Person, seller_id)
    if person is None or not person.is_active or not person.is_seller:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendedor no encontrado")
    return person


def _locked_products(db: Session, product_ids: set[str]) -> dict[str, Product]:
    products = list(
        db.scalars(
            select(Product)
            .where(Product.id.in_(sorted(product_ids)))
            .order_by(Product.id)
            .with_for_update()
        )
    )
    by_id = {product.id: product for product in products}
    if set(by_id) != product_ids or any(not product.is_active for product in products):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto no encontrado")
    return by_id


def _lock_stock(
    db: Session,
    products: dict[str, Product],
    quantities: dict[str, Decimal],
    actor: User,
    source_type: str,
    source_id: str,
) -> None:
    for product_id, quantity in quantities.items():
        product = products[product_id]
        if not product.track_stock:
            continue
        balance = product.stock_quantity
        if balance < quantity:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock insuficiente para {product.name}",
            )
        product.stock_quantity = balance - quantity
        db.add(
            InventoryMovement(
                product_id=product.id,
                quantity=-quantity,
                balance_after=product.stock_quantity,
                reason="sale" if source_type == "sale" else "credit_withdrawal",
                source_type=source_type,
                source_id=source_id,
                actor_id=actor.id,
            )
        )


def _destination_map(db: Session, owner_ids: set[str], destinations: list[Any]) -> dict[str, Any]:
    by_owner = {destination.owner_id: destination for destination in destinations}
    if len(by_owner) != len(destinations) or set(by_owner) != owner_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Indicá el destino del cobro para cada propietario involucrado",
        )
    owners = {
        person.id: person for person in db.scalars(select(Person).where(Person.id.in_(owner_ids)))
    }
    if set(owners) != owner_ids or any(not owner.is_owner for owner in owners.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Propietario de producto inválido",
        )
    return {owner_id: (owners[owner_id], by_owner[owner_id]) for owner_id in owner_ids}


def create_sale(db: Session, payload: SaleCreate, actor: User, idempotency_key: str) -> Sale:
    digest = _request_hash(payload)
    existing = _existing_sale(db, idempotency_key, digest)
    if existing is not None:
        return existing

    seller = _seller(db, payload.seller_id)
    customer = db.get(Customer, payload.customer_id) if payload.customer_id else None
    if payload.customer_id and (customer is None or not customer.is_active):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cliente no encontrado")

    requested: dict[str, Decimal] = {}
    for line in payload.items:
        requested[line.product_id] = requested.get(line.product_id, Decimal("0")) + line.quantity
    products = _locked_products(db, set(requested))
    current_prices = {product_id: current_price(db, product_id) for product_id in products}
    if any(price is None for price in current_prices.values()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hay productos sin precio vigente",
        )
    owner_ids = {products[line.product_id].owner_id for line in payload.items}
    destinations = _destination_map(db, owner_ids, payload.owner_destinations)
    sale = Sale(
        id=str(uuid4()),
        seller_id=seller.id,
        operator_id=actor.id,
        customer_id=customer.id if customer else None,
        customer_name_snapshot=customer.name if customer else "Cliente desconocido",
        payment_method=payload.payment_method,
        total=Decimal("0"),
        idempotency_key=idempotency_key,
        request_hash=digest,
    )
    db.add(sale)
    db.flush()

    allocations: dict[str, Decimal] = {owner_id: Decimal("0") for owner_id in owner_ids}
    total = Decimal("0")
    for line in payload.items:
        product = products[line.product_id]
        price = current_prices[line.product_id]
        assert price is not None
        line_total = (line.quantity * price).quantize(CENT, rounding=ROUND_HALF_UP)
        total += line_total
        allocations[product.owner_id] += line_total
        owner = destinations[product.owner_id][0]
        db.add(
            SaleItem(
                sale_id=sale.id,
                product_id=product.id,
                product_name_snapshot=product.name,
                owner_id=owner.id,
                owner_name_snapshot=owner.name,
                sale_unit_snapshot=product.sale_unit,
                quantity=line.quantity,
                unit_price=price,
                total=line_total,
            )
        )
    sale.total = total.quantize(CENT)
    for owner_id, amount in allocations.items():
        owner, destination = destinations[owner_id]
        db.add(
            SaleAllocation(
                sale_id=sale.id,
                owner_id=owner_id,
                owner_name_snapshot=owner.name,
                amount=amount,
                destination_type=destination.destination_type,
                delivered_to_owner=destination.delivered_to_owner,
            )
        )
    _lock_stock(db, products, requested, actor, "sale", sale.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = _existing_sale(db, idempotency_key, digest)
        if existing is not None:
            return existing
        raise
    db.refresh(sale)
    return sale


def create_credit_withdrawal(
    db: Session, payload: CreditWithdrawalCreate, actor: User, idempotency_key: str
) -> CreditWithdrawal:
    digest = _request_hash(payload)
    existing = _existing_withdrawal(db, idempotency_key, digest)
    if existing is not None:
        return existing

    customer = db.get(Customer, payload.customer_id)
    if customer is None or not customer.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cliente no encontrado")
    seller = _seller(db, payload.seller_id)
    requested: dict[str, Decimal] = {}
    for line in payload.items:
        requested[line.product_id] = requested.get(line.product_id, Decimal("0")) + line.quantity
    products = _locked_products(db, set(requested))
    withdrawal = CreditWithdrawal(
        id=str(uuid4()),
        customer_id=customer.id,
        seller_id=seller.id,
        operator_id=actor.id,
        note=payload.note,
        idempotency_key=idempotency_key,
        request_hash=digest,
    )
    db.add(withdrawal)
    db.flush()
    for line in payload.items:
        product = products[line.product_id]
        owner = db.get(Person, product.owner_id)
        if owner is None or not owner.is_owner:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Propietario de producto inválido",
            )
        db.add(
            CreditItem(
                withdrawal_id=withdrawal.id,
                product_id=product.id,
                product_name_snapshot=product.name,
                owner_id=owner.id,
                owner_name_snapshot=owner.name,
                sale_unit_snapshot=product.sale_unit,
                quantity=line.quantity,
                outstanding_quantity=line.quantity,
            )
        )
    _lock_stock(db, products, requested, actor, "credit_withdrawal", withdrawal.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = _existing_withdrawal(db, idempotency_key, digest)
        if existing is not None:
            return existing
        raise
    db.refresh(withdrawal)
    return withdrawal


def current_price(db: Session, product_id: str) -> Decimal | None:
    price = db.scalar(
        select(ProductPrice.amount)
        .where(ProductPrice.product_id == product_id)
        .order_by(ProductPrice.effective_at.desc(), ProductPrice.id.desc())
        .limit(1)
    )
    return price


def settle_credit(
    db: Session,
    withdrawal_id: str,
    payload: CreditSettlementCreate,
    actor: User,
    idempotency_key: str,
) -> CreditSettlement:
    digest = _request_hash(payload)
    existing = _existing_settlement(db, idempotency_key, digest)
    if existing is not None:
        if existing.withdrawal_id != withdrawal_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="La clave de idempotencia ya se utilizó para otro fiado",
            )
        return existing
    withdrawal = db.scalar(
        select(CreditWithdrawal).where(CreditWithdrawal.id == withdrawal_id).with_for_update()
    )
    if withdrawal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fiado no encontrado")

    item_ids = {line.credit_item_id for line in payload.items}
    if len(item_ids) != len(payload.items):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Líneas duplicadas"
        )
    credit_items = list(
        db.scalars(
            select(CreditItem)
            .where(CreditItem.id.in_(item_ids), CreditItem.withdrawal_id == withdrawal_id)
            .order_by(CreditItem.id)
            .with_for_update()
        )
    )
    if len(credit_items) != len(item_ids) or any(
        item.outstanding_quantity <= 0 for item in credit_items
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Una o más líneas ya fueron cobradas"
        )
    products = _locked_products(db, {item.product_id for item in credit_items})

    price_confirmations = {line.credit_item_id: line.expected_unit_price for line in payload.items}
    totals: dict[str, Decimal] = {}
    total = Decimal("0")
    for item in credit_items:
        product = products[item.product_id]
        price = current_price(db, product.id)
        if price is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"El producto {product.name} no tiene un precio vigente",
            )
        if price_confirmations[item.id] != price:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cambió un precio; actualizá el importe y volvé a confirmar",
            )
        line_total = (item.outstanding_quantity * price).quantize(CENT, rounding=ROUND_HALF_UP)
        totals[item.id] = line_total
        total += line_total

    owner_ids = {item.owner_id for item in credit_items}
    destinations = _destination_map(db, owner_ids, payload.owner_destinations)
    settlement = CreditSettlement(
        id=str(uuid4()),
        withdrawal_id=withdrawal.id,
        operator_id=actor.id,
        payment_method=payload.payment_method,
        total=total.quantize(CENT),
        idempotency_key=idempotency_key,
        request_hash=digest,
    )
    db.add(settlement)
    db.flush()
    owner_totals = {owner_id: Decimal("0") for owner_id in owner_ids}
    for item in credit_items:
        product = products[item.product_id]
        owner, _ = destinations[item.owner_id]
        price = current_price(db, product.id)
        assert price is not None
        quantity = item.outstanding_quantity
        line_total = totals[item.id]
        owner_totals[item.owner_id] += line_total
        db.add(
            CreditSettlementItem(
                settlement_id=settlement.id,
                credit_item_id=item.id,
                product_id=product.id,
                product_name_snapshot=item.product_name_snapshot,
                owner_id=item.owner_id,
                owner_name_snapshot=item.owner_name_snapshot,
                sale_unit_snapshot=item.sale_unit_snapshot,
                quantity=quantity,
                unit_price=price,
                total=line_total,
            )
        )
        item.outstanding_quantity = Decimal("0")
    for owner_id, amount in owner_totals.items():
        owner, destination = destinations[owner_id]
        db.add(
            CreditSettlementAllocation(
                settlement_id=settlement.id,
                owner_id=owner.id,
                owner_name_snapshot=owner.name,
                amount=amount,
                destination_type=destination.destination_type,
                delivered_to_owner=destination.delivered_to_owner,
            )
        )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = _existing_settlement(db, idempotency_key, digest)
        if existing is not None:
            return existing
        raise
    db.refresh(settlement)
    return settlement
