"""Load initial data. Runs on every container start; only seeds an empty database."""

import datetime as dt
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Account, Expense

ACCOUNTS = [(1, "Oak Street LLC"), (2, "Riverside Homes LLC")]
EXPENSES = [
    (1, 1, dt.date(2026, 11, 5), "Acme Plumbing", Decimal("1250.00")),
    (2, 1, dt.date(2026, 11, 10), "City Electric", Decimal("320.45")),
    (3, 1, dt.date(2026, 11, 15), "GreenLawn Care", Decimal("480.00")),
    (4, 2, dt.date(2026, 11, 20), "SafeHome Insurance", Decimal("2100.00")),
    (5, 2, dt.date(2026, 12, 1), "City Electric", Decimal("298.10")),
]


def seed(db: Session) -> bool:
    """Insert seed rows if no account exists yet. Returns True if data was inserted."""
    # Gate on "database is empty" rather than per-row upserts, so expenses the user
    # deleted do not come back on the next restart.
    if db.scalar(select(Account.id).limit(1)) is not None:
        return False
    db.add_all(Account(id=id_, name=name) for id_, name in ACCOUNTS)
    db.flush()  # accounts must exist before expenses reference them
    db.add_all(
        Expense(id=id_, account_id=acc, date=date, vendor=vendor, amount=amount)
        for id_, acc, date, vendor, amount in EXPENSES
    )
    db.commit()
    return True


if __name__ == "__main__":
    with SessionLocal() as session:
        print("Seed data loaded." if seed(session) else "Database already seeded, skipping.")
