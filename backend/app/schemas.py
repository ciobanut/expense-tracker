import datetime as dt
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ExpenseIn(BaseModel):
    # No account_id here: it comes only from the X-Account-Id header.
    # Unknown body fields (including account_id) are ignored.
    date: dt.date
    vendor: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
    amount: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
    note: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=500)] = None


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: dt.date
    vendor: str
    amount: Decimal  # serialized as a JSON string ("1250.00") to keep exact cents
    note: str | None
