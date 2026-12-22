from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

PaymentMethod = Literal["efectivo", "transferencia", "otro"]
CreditPaymentMethod = Literal["efectivo", "transferencia"]
PaymentDestination = Literal["cash_register", "owner_account"]


class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("El nombre no puede estar vacío")
        return normalized


class CustomerResponse(BaseModel):
    id: str
    name: str


class OwnerDestinationInput(BaseModel):
    owner_id: str
    destination_type: PaymentDestination
    delivered_to_owner: bool = False

    @model_validator(mode="after")
    def validate_delivery(self) -> "OwnerDestinationInput":
        if self.destination_type == "cash_register" and self.delivered_to_owner:
            raise ValueError("No se puede marcar como entregado un dinero que sigue en caja")
        return self


class SaleLineCreate(BaseModel):
    product_id: str
    quantity: Decimal = Field(gt=0, decimal_places=3)


class SaleCreate(BaseModel):
    seller_id: str
    customer_id: str | None = None
    payment_method: PaymentMethod
    items: list[SaleLineCreate] = Field(min_length=1)
    owner_destinations: list[OwnerDestinationInput] = Field(min_length=1)


class SaleLineResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    owner_id: str
    owner_name: str
    sale_unit: str
    quantity: Decimal
    unit_price: Decimal
    total: Decimal


class SaleAllocationResponse(BaseModel):
    owner_id: str
    owner_name: str
    amount: Decimal
    destination_type: PaymentDestination
    delivered_to_owner: bool


class SaleResponse(BaseModel):
    id: str
    customer_id: str | None
    customer_name: str
    seller_id: str
    seller_name: str
    operator_id: str
    payment_method: PaymentMethod
    total: Decimal
    occurred_at: datetime
    items: list[SaleLineResponse]
    allocations: list[SaleAllocationResponse]


class CreditWithdrawalLineCreate(BaseModel):
    product_id: str
    quantity: Decimal = Field(gt=0, decimal_places=3)


class CreditWithdrawalCreate(BaseModel):
    customer_id: str
    seller_id: str
    items: list[CreditWithdrawalLineCreate] = Field(min_length=1)
    note: str | None = Field(default=None, max_length=500)


class CreditItemResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    owner_id: str
    owner_name: str
    sale_unit: str
    quantity: Decimal
    outstanding_quantity: Decimal
    current_price: Decimal | None
    estimated_total: Decimal | None


class CreditSettlementSummary(BaseModel):
    id: str
    total: Decimal
    payment_method: PaymentMethod
    settled_at: datetime


class CreditWithdrawalResponse(BaseModel):
    id: str
    customer_id: str
    customer_name: str
    seller_id: str
    seller_name: str
    operator_id: str
    occurred_at: datetime
    note: str | None
    items: list[CreditItemResponse]
    estimated_total: Decimal | None
    is_settled: bool
    settlements: list[CreditSettlementSummary]


class CreditSettlementItemConfirmation(BaseModel):
    credit_item_id: str
    expected_unit_price: Decimal = Field(ge=0, decimal_places=2)


class CreditSettlementCreate(BaseModel):
    payment_method: CreditPaymentMethod
    items: list[CreditSettlementItemConfirmation] = Field(min_length=1)
    owner_destinations: list[OwnerDestinationInput] = Field(min_length=1)


class CreditSettlementLineResponse(BaseModel):
    credit_item_id: str
    product_name: str
    owner_id: str
    owner_name: str
    sale_unit: str
    quantity: Decimal
    unit_price: Decimal
    total: Decimal


class CreditSettlementResponse(BaseModel):
    id: str
    withdrawal_id: str
    total: Decimal
    payment_method: PaymentMethod
    settled_at: datetime
    items: list[CreditSettlementLineResponse]
    allocations: list[SaleAllocationResponse]
