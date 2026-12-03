"""Add immutable sales, customer credits, and settlements.

Revision ID: 20261203_0003
Revises: 20261130_0002
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261203_0003"
down_revision: str | None = "20261130_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "customers",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index("ix_customers_active_name", "customers", ["is_active", "name"])

    op.create_table(
        "sales",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "seller_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "operator_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("customer_id", sa.String(36), sa.ForeignKey("customers.id", ondelete="RESTRICT")),
        sa.Column("customer_name_snapshot", sa.String(120), nullable=False),
        sa.Column("payment_method", sa.String(20), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("idempotency_key", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.CheckConstraint("total >= 0", name="ck_sales_total_non_negative"),
        sa.CheckConstraint(
            "payment_method IN ('efectivo','transferencia','otro')",
            name="ck_sales_payment_method",
        ),
        sa.UniqueConstraint("idempotency_key", name="uq_sales_idempotency_key"),
    )
    op.create_index("ix_sales_seller_id", "sales", ["seller_id"])
    op.create_index("ix_sales_operator_id", "sales", ["operator_id"])
    op.create_index("ix_sales_customer_id", "sales", ["customer_id"])
    op.create_index("ix_sales_occurred_at", "sales", ["occurred_at"])

    op.create_table(
        "sale_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "sale_id", sa.String(36), sa.ForeignKey("sales.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "product_id",
            sa.String(36),
            sa.ForeignKey("products.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("product_name_snapshot", sa.String(160), nullable=False),
        sa.Column(
            "owner_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("owner_name_snapshot", sa.String(120), nullable=False),
        sa.Column("sale_unit_snapshot", sa.String(20), nullable=False),
        sa.Column("quantity", sa.Numeric(14, 3), nullable=False),
        sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_sale_items_quantity_positive"),
        sa.CheckConstraint("unit_price >= 0", name="ck_sale_items_price_non_negative"),
        sa.CheckConstraint("total >= 0", name="ck_sale_items_total_non_negative"),
    )
    op.create_index("ix_sale_items_sale_id", "sale_items", ["sale_id"])
    op.create_index("ix_sale_items_product_id", "sale_items", ["product_id"])
    op.create_index("ix_sale_items_owner_id", "sale_items", ["owner_id"])

    op.create_table(
        "sale_allocations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "sale_id", sa.String(36), sa.ForeignKey("sales.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "owner_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("owner_name_snapshot", sa.String(120), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("destination_type", sa.String(20), nullable=False),
        sa.Column("delivered_to_owner", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.CheckConstraint("amount >= 0", name="ck_sale_allocations_amount_non_negative"),
        sa.CheckConstraint(
            "destination_type IN ('cash_register','owner_account')",
            name="ck_sale_allocations_destination",
        ),
        sa.CheckConstraint(
            "destination_type = 'owner_account' OR delivered_to_owner = false",
            name="ck_sale_allocations_delivery_destination",
        ),
        sa.UniqueConstraint("sale_id", "owner_id", name="uq_sale_allocations_owner"),
    )
    op.create_index("ix_sale_allocations_sale_id", "sale_allocations", ["sale_id"])
    op.create_index("ix_sale_allocations_owner_id", "sale_allocations", ["owner_id"])

    op.create_table(
        "credit_withdrawals",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "customer_id",
            sa.String(36),
            sa.ForeignKey("customers.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "seller_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "operator_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("note", sa.Text()),
        sa.Column("idempotency_key", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.UniqueConstraint("idempotency_key", name="uq_credit_withdrawals_idempotency"),
    )
    op.create_index("ix_credit_withdrawals_customer_id", "credit_withdrawals", ["customer_id"])
    op.create_index("ix_credit_withdrawals_seller_id", "credit_withdrawals", ["seller_id"])
    op.create_index("ix_credit_withdrawals_operator_id", "credit_withdrawals", ["operator_id"])
    op.create_index("ix_credit_withdrawals_occurred_at", "credit_withdrawals", ["occurred_at"])

    op.create_table(
        "credit_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "withdrawal_id",
            sa.String(36),
            sa.ForeignKey("credit_withdrawals.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            sa.String(36),
            sa.ForeignKey("products.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("product_name_snapshot", sa.String(160), nullable=False),
        sa.Column(
            "owner_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("owner_name_snapshot", sa.String(120), nullable=False),
        sa.Column("sale_unit_snapshot", sa.String(20), nullable=False),
        sa.Column("quantity", sa.Numeric(14, 3), nullable=False),
        sa.Column("outstanding_quantity", sa.Numeric(14, 3), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_credit_items_quantity_positive"),
        sa.CheckConstraint(
            "outstanding_quantity >= 0", name="ck_credit_items_outstanding_non_negative"
        ),
        sa.CheckConstraint(
            "outstanding_quantity <= quantity", name="ck_credit_items_outstanding_lte_quantity"
        ),
    )
    op.create_index("ix_credit_items_withdrawal_id", "credit_items", ["withdrawal_id"])
    op.create_index("ix_credit_items_product_id", "credit_items", ["product_id"])
    op.create_index("ix_credit_items_owner_id", "credit_items", ["owner_id"])

    op.create_table(
        "credit_settlements",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "withdrawal_id",
            sa.String(36),
            sa.ForeignKey("credit_withdrawals.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "operator_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("payment_method", sa.String(20), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.Column(
            "settled_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("idempotency_key", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.CheckConstraint("total >= 0", name="ck_credit_settlements_total_non_negative"),
        sa.CheckConstraint(
            "payment_method IN ('efectivo','transferencia','otro')",
            name="ck_credit_settlements_payment_method",
        ),
        sa.UniqueConstraint("idempotency_key", name="uq_credit_settlements_idempotency"),
    )
    op.create_index("ix_credit_settlements_withdrawal_id", "credit_settlements", ["withdrawal_id"])
    op.create_index("ix_credit_settlements_operator_id", "credit_settlements", ["operator_id"])
    op.create_index("ix_credit_settlements_settled_at", "credit_settlements", ["settled_at"])

    op.create_table(
        "credit_settlement_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "settlement_id",
            sa.String(36),
            sa.ForeignKey("credit_settlements.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "credit_item_id",
            sa.String(36),
            sa.ForeignKey("credit_items.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            sa.String(36),
            sa.ForeignKey("products.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("product_name_snapshot", sa.String(160), nullable=False),
        sa.Column(
            "owner_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("owner_name_snapshot", sa.String(120), nullable=False),
        sa.Column("sale_unit_snapshot", sa.String(20), nullable=False),
        sa.Column("quantity", sa.Numeric(14, 3), nullable=False),
        sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_credit_settlement_items_quantity_positive"),
        sa.CheckConstraint("unit_price >= 0", name="ck_credit_settlement_items_price_non_negative"),
        sa.CheckConstraint("total >= 0", name="ck_credit_settlement_items_total_non_negative"),
        sa.UniqueConstraint("settlement_id", "credit_item_id", name="uq_settlement_credit_item"),
    )
    op.create_index(
        "ix_credit_settlement_items_settlement_id", "credit_settlement_items", ["settlement_id"]
    )
    op.create_index(
        "ix_credit_settlement_items_credit_item_id",
        "credit_settlement_items",
        ["credit_item_id"],
    )
    op.create_index(
        "ix_credit_settlement_items_product_id", "credit_settlement_items", ["product_id"]
    )
    op.create_index("ix_credit_settlement_items_owner_id", "credit_settlement_items", ["owner_id"])

    op.create_table(
        "credit_settlement_allocations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "settlement_id",
            sa.String(36),
            sa.ForeignKey("credit_settlements.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "owner_id",
            sa.String(36),
            sa.ForeignKey("people.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("owner_name_snapshot", sa.String(120), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("destination_type", sa.String(20), nullable=False),
        sa.Column("delivered_to_owner", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.CheckConstraint(
            "amount >= 0", name="ck_credit_settlement_allocations_amount_non_negative"
        ),
        sa.CheckConstraint(
            "destination_type IN ('cash_register','owner_account')",
            name="ck_credit_settlement_allocations_destination",
        ),
        sa.CheckConstraint(
            "destination_type = 'owner_account' OR delivered_to_owner = false",
            name="ck_credit_settlement_allocations_delivery_destination",
        ),
        sa.UniqueConstraint("settlement_id", "owner_id", name="uq_settlement_allocations_owner"),
    )
    op.create_index(
        "ix_credit_settlement_allocations_settlement_id",
        "credit_settlement_allocations",
        ["settlement_id"],
    )
    op.create_index(
        "ix_credit_settlement_allocations_owner_id",
        "credit_settlement_allocations",
        ["owner_id"],
    )


def downgrade() -> None:
    op.drop_table("credit_settlement_allocations")
    op.drop_table("credit_settlement_items")
    op.drop_table("credit_settlements")
    op.drop_table("credit_items")
    op.drop_table("credit_withdrawals")
    op.drop_table("sale_allocations")
    op.drop_table("sale_items")
    op.drop_table("sales")
    op.drop_index("ix_customers_active_name", table_name="customers")
    op.drop_table("customers")
