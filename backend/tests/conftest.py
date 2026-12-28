"""Test setup.

The app reads DATABASE_URL at import time, so we point it at the test database
*before* importing anything from `app`. This guarantees tests never touch the main DB,
even inside the backend container where DATABASE_URL is set to it.

TEST_DATABASE_URL defaults to a throwaway SQLite file; set it to a separate MariaDB
database to run the same tests against the real engine.
"""

import os
import tempfile
from pathlib import Path

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/test.db"
)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import delete, event  # noqa: E402

from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Account, Expense  # noqa: E402

if engine.dialect.name == "sqlite":
    # SQLite ignores foreign keys unless asked to enforce them.
    @event.listens_for(engine, "connect")
    def _enable_sqlite_fks(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")


@pytest.fixture(scope="session", autouse=True)
def schema():
    # Same path as production: tables come from migrations, never create_all.
    command.upgrade(Config(str(Path(__file__).parents[1] / "alembic.ini")), "head")


@pytest.fixture(autouse=True)
def accounts(schema):
    """Start every test with two empty accounts."""
    with SessionLocal() as db:
        db.execute(delete(Expense))
        db.execute(delete(Account))
        db.add_all([Account(id=1, name="Account One"), Account(id=2, name="Account Two")])
        db.commit()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session
