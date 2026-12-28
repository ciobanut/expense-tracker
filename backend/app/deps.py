from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.db import DbSession
from app.models import Account


def get_current_account(
    db: DbSession, x_account_id: Annotated[str | None, Header()] = None
) -> Account:
    """Resolve the current account from X-Account-Id (simplified stand-in for auth)."""
    account = None
    # Parsed by hand so a malformed value gives 401, not FastAPI's 422.
    # Length cap keeps the id inside a 64-bit integer.
    if x_account_id and x_account_id.isascii() and x_account_id.isdigit() and len(x_account_id) <= 18:
        account = db.get(Account, int(x_account_id))
    if account is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or unknown X-Account-Id header")
    return account


CurrentAccount = Annotated[Account, Depends(get_current_account)]
