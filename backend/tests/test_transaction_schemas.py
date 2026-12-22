import pytest
from pydantic import ValidationError

from app.schemas.transactions import CreditSettlementCreate


@pytest.mark.parametrize("payment_method", ["efectivo", "transferencia"])
def test_credit_settlement_accepts_supported_payment_methods(payment_method: str) -> None:
    payload = CreditSettlementCreate.model_validate(
        {
            "payment_method": payment_method,
            "items": [{"credit_item_id": "credit-item-1", "expected_unit_price": "100.00"}],
            "owner_destinations": [
                {"owner_id": "owner-1", "destination_type": "cash_register"}
            ],
        }
    )

    assert payload.payment_method == payment_method


def test_credit_settlement_rejects_other_payment_method() -> None:
    with pytest.raises(ValidationError):
        CreditSettlementCreate.model_validate(
            {
                "payment_method": "otro",
                "items": [
                    {"credit_item_id": "credit-item-1", "expected_unit_price": "100.00"}
                ],
                "owner_destinations": [
                    {"owner_id": "owner-1", "destination_type": "cash_register"}
                ],
            }
        )
