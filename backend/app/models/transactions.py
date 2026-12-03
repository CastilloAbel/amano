from datetime import datetime
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Customer(Base):
    __tablename__ = "customers"
    __table_args__ = (Index("ix_customers_active_name", "is_active", "name"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (
        CheckConstraint("total >= 0", name="ck_sales_total_non_negative"),
        CheckConstraint(
            "payment_method IN ('efectivo','transferencia','otro')",
            name="ck_sales_payment_method",
        ),
        UniqueConstraint("idempotency_key", name="uq_sales_idempotency_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    seller_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    operator_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    customer_id: Mapped[str | None] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), index=True
    )
    customer_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    idempotency_key: Mapped[str] = mapped_column(String(100), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class SaleItem(Base):
    __tablename__ = "sale_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_sale_items_quantity_positive"),
        CheckConstraint("unit_price >= 0", name="ck_sale_items_price_non_negative"),
        CheckConstraint("total >= 0", name="ck_sale_items_total_non_negative"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    sale_id: Mapped[str] = mapped_column(
        ForeignKey("sales.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_id: Mapped[str] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    sale_unit_snapshot: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)


class SaleAllocation(Base):
    __tablename__ = "sale_allocations"
    __table_args__ = (
        CheckConstraint("amount >= 0", name="ck_sale_allocations_amount_non_negative"),
        CheckConstraint(
            "destination_type IN ('cash_register','owner_account')",
            name="ck_sale_allocations_destination",
        ),
        CheckConstraint(
            "destination_type = 'owner_account' OR delivered_to_owner = false",
            name="ck_sale_allocations_delivery_destination",
        ),
        UniqueConstraint("sale_id", "owner_id", name="uq_sale_allocations_owner"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    sale_id: Mapped[str] = mapped_column(
        ForeignKey("sales.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    destination_type: Mapped[str] = mapped_column(String(20), nullable=False)
    delivered_to_owner: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class CreditWithdrawal(Base):
    __tablename__ = "credit_withdrawals"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_credit_withdrawals_idempotency"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    customer_id: Mapped[str] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    seller_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    operator_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    note: Mapped[str | None] = mapped_column(Text)
    idempotency_key: Mapped[str] = mapped_column(String(100), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class CreditItem(Base):
    __tablename__ = "credit_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_credit_items_quantity_positive"),
        CheckConstraint(
            "outstanding_quantity >= 0", name="ck_credit_items_outstanding_non_negative"
        ),
        CheckConstraint(
            "outstanding_quantity <= quantity", name="ck_credit_items_outstanding_lte_quantity"
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    withdrawal_id: Mapped[str] = mapped_column(
        ForeignKey("credit_withdrawals.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_id: Mapped[str] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    sale_unit_snapshot: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    outstanding_quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)


class CreditSettlement(Base):
    __tablename__ = "credit_settlements"
    __table_args__ = (
        CheckConstraint("total >= 0", name="ck_credit_settlements_total_non_negative"),
        CheckConstraint(
            "payment_method IN ('efectivo','transferencia','otro')",
            name="ck_credit_settlements_payment_method",
        ),
        UniqueConstraint("idempotency_key", name="uq_credit_settlements_idempotency"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    withdrawal_id: Mapped[str] = mapped_column(
        ForeignKey("credit_withdrawals.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    operator_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    settled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    idempotency_key: Mapped[str] = mapped_column(String(100), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class CreditSettlementItem(Base):
    __tablename__ = "credit_settlement_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_credit_settlement_items_quantity_positive"),
        CheckConstraint("unit_price >= 0", name="ck_credit_settlement_items_price_non_negative"),
        CheckConstraint("total >= 0", name="ck_credit_settlement_items_total_non_negative"),
        UniqueConstraint("settlement_id", "credit_item_id", name="uq_settlement_credit_item"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    settlement_id: Mapped[str] = mapped_column(
        ForeignKey("credit_settlements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    credit_item_id: Mapped[str] = mapped_column(
        ForeignKey("credit_items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_id: Mapped[str] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    sale_unit_snapshot: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)


class CreditSettlementAllocation(Base):
    __tablename__ = "credit_settlement_allocations"
    __table_args__ = (
        CheckConstraint("amount >= 0", name="ck_credit_settlement_allocations_amount_non_negative"),
        CheckConstraint(
            "destination_type IN ('cash_register','owner_account')",
            name="ck_credit_settlement_allocations_destination",
        ),
        CheckConstraint(
            "destination_type = 'owner_account' OR delivered_to_owner = false",
            name="ck_credit_settlement_allocations_delivery_destination",
        ),
        UniqueConstraint("settlement_id", "owner_id", name="uq_settlement_allocations_owner"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    settlement_id: Mapped[str] = mapped_column(
        ForeignKey("credit_settlements.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_id: Mapped[str] = mapped_column(
        ForeignKey("people.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    owner_name_snapshot: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    destination_type: Mapped[str] = mapped_column(String(20), nullable=False)
    delivered_to_owner: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
