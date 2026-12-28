from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError

from app.errors import validation_exception_handler
from app.routers import accounts, expenses

app = FastAPI(title="Expense Tracker API")
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.include_router(accounts.router)
app.include_router(expenses.router)
