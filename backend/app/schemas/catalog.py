from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class PersonCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    is_owner: bool = True
    is_seller: bool = True


class PersonResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    is_owner: bool
    is_seller: bool
    is_active: bool


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_changes(self) -> "CategoryUpdate":
        if self.name is None and self.is_active is None:
            raise ValueError("Se requiere un cambio para la categoría")
        if self.name is not None and not self.name.strip():
            raise ValueError("El nombre no puede estar vacío")
        return self


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    is_active: bool


class ProductCreate(BaseModel):
    owner_id: str
    category_id: str
    name: str = Field(min_length=1, max_length=160)
    sku: str | None = Field(default=None, max_length=80)
    sale_unit: str
    track_stock: bool = True
    notes: str | None = None


class ProductUpdate(BaseModel):
    owner_id: str | None = None
    category_id: str | None = None
    name: str | None = Field(default=None, min_length=1, max_length=160)
    sku: str | None = Field(default=None, max_length=80)
    sale_unit: str | None = None
    track_stock: bool | None = None
    is_active: bool | None = None
    notes: str | None = None


class ProductPriceCreate(BaseModel):
    amount: Decimal = Field(gt=-1, decimal_places=2)


class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    sku: str | None
    sale_unit: str
    stock_quantity: Decimal
    track_stock: bool
    is_active: bool
    notes: str | None
    owner: PersonResponse
    category: CategoryResponse
    current_price: Decimal | None = None


class InventoryMovementCreate(BaseModel):
    product_id: str
    quantity: Decimal = Field(decimal_places=3)
    reason: str = Field(min_length=1, max_length=40)
    note: str | None = None

    @field_validator("quantity")
    @classmethod
    def quantity_must_be_nonzero(cls, value: Decimal) -> Decimal:
        if value == 0:
            raise ValueError("La cantidad del movimiento no puede ser cero")
        return value


class InventoryMovementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    product_id: str
    quantity: Decimal
    balance_after: Decimal
    reason: str
    source_type: str
    source_id: str | None
    occurred_at: datetime
    note: str | None


class PurchaseItemCreate(BaseModel):
    product_id: str
    quantity: Decimal = Field(gt=0, decimal_places=3)
    acquisition_cost: Decimal | None = Field(default=None, ge=0, decimal_places=2)


class PurchaseCreate(BaseModel):
    supplier: str | None = Field(default=None, max_length=160)
    purchased_at: datetime | None = None
    note: str | None = None
    items: list[PurchaseItemCreate] = Field(min_length=1)
