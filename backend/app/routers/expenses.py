from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import DbSession
from app.deps import CurrentAccount
from app.models import Account, Expense
from app.schemas import ExpenseIn, ExpenseOut

router = APIRouter(prefix="/api/expenses", tags=["expenses"])


def get_own_expense(db: Session, account: Account, expense_id: int) -> Expense:
    # Filtering by account_id makes another account's expense look exactly like a missing one.
    expense = db.scalar(
        select(Expense).where(Expense.id == expense_id, Expense.account_id == account.id)
    )
    if expense is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    return expense


@router.get("", response_model=list[ExpenseOut])
def list_expenses(db: DbSession, account: CurrentAccount):
    query = (
        select(Expense)
        .where(Expense.account_id == account.id)
        .order_by(Expense.date.desc(), Expense.id.desc())
    )
    return db.scalars(query).all()


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(data: ExpenseIn, db: DbSession, account: CurrentAccount):
    expense = Expense(**data.model_dump(), account_id=account.id)
    db.add(expense)
    db.commit()
    db.refresh(expense)  # return the stored DECIMAL(12,2) value ("10.00"), not the client's input ("1e1")
    return expense


@router.get("/{expense_id}", response_model=ExpenseOut)
def get_expense(expense_id: int, db: DbSession, account: CurrentAccount):
    return get_own_expense(db, account, expense_id)


@router.put("/{expense_id}", response_model=ExpenseOut)
def update_expense(expense_id: int, data: ExpenseIn, db: DbSession, account: CurrentAccount):
    expense = get_own_expense(db, account, expense_id)
    for field, value in data.model_dump().items():
        setattr(expense, field, value)
    db.commit()
    db.refresh(expense)
    return expense


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(expense_id: int, db: DbSession, account: CurrentAccount):
    db.delete(get_own_expense(db, account, expense_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
