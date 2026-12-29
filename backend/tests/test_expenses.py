from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.models import Account, Expense
from app.seed import seed

PAYLOAD = {"date": "2026-12-10", "vendor": "Acme Plumbing", "amount": "150.25", "note": "Leak"}


def as_account(account_id: int) -> dict:
    return {"X-Account-Id": str(account_id)}


def create(client, account_id: int, **overrides) -> dict:
    response = client.post("/api/expenses", json={**PAYLOAD, **overrides}, headers=as_account(account_id))
    assert response.status_code == 201, response.text
    return response.json()


def test_create_expense_appears_in_list(client):
    created = create(client, 1)

    assert created["vendor"] == "Acme Plumbing"
    assert created["amount"] == "150.25"
    listed = client.get("/api/expenses", headers=as_account(1)).json()
    assert [e["id"] for e in listed] == [created["id"]]


def test_list_is_newest_first(client):
    older = create(client, 1, date="2026-11-01")
    newer = create(client, 1, date="2026-12-01")

    listed = client.get("/api/expenses", headers=as_account(1)).json()
    assert [e["id"] for e in listed] == [newer["id"], older["id"]]


def test_list_contains_only_own_expenses(client):
    own = create(client, 1)
    create(client, 2, vendor="Someone Else")

    listed = client.get("/api/expenses", headers=as_account(1)).json()
    assert [e["id"] for e in listed] == [own["id"]]


def test_read_foreign_expense_returns_404(client):
    foreign = create(client, 2)

    response = client.get(f"/api/expenses/{foreign['id']}", headers=as_account(1))
    assert response.status_code == 404
    # Same response as for an id that does not exist at all.
    assert response.json() == client.get("/api/expenses/999999", headers=as_account(1)).json()


def test_update_and_delete_foreign_expense_return_404_and_keep_record(client):
    foreign = create(client, 2)
    url = f"/api/expenses/{foreign['id']}"

    update = client.put(url, json={**PAYLOAD, "vendor": "Hacked", "amount": "1.00"}, headers=as_account(1))
    delete = client.delete(url, headers=as_account(1))

    assert update.status_code == 404
    assert delete.status_code == 404
    assert client.get(url, headers=as_account(2)).json() == foreign


def test_owner_can_update_and_delete(client):
    own = create(client, 1)
    url = f"/api/expenses/{own['id']}"

    updated = client.put(url, json={**PAYLOAD, "vendor": "City Electric", "note": None}, headers=as_account(1))
    assert updated.status_code == 200
    assert updated.json()["vendor"] == "City Electric"
    assert updated.json()["note"] is None

    assert client.delete(url, headers=as_account(1)).status_code == 204
    assert client.get(url, headers=as_account(1)).status_code == 404


@pytest.mark.parametrize("amount", ["-10.00", "0"])
def test_non_positive_amount_returns_422(client, amount):
    response = client.post("/api/expenses", json={**PAYLOAD, "amount": amount}, headers=as_account(1))
    assert response.status_code == 422


@pytest.mark.parametrize("vendor", ["", "   "])
def test_blank_vendor_returns_422(client, vendor):
    response = client.post("/api/expenses", json={**PAYLOAD, "vendor": vendor}, headers=as_account(1))
    assert response.status_code == 422


def test_amount_with_more_than_two_decimals_returns_422(client):
    response = client.post("/api/expenses", json={**PAYLOAD, "amount": "1.005"}, headers=as_account(1))
    assert response.status_code == 422


@pytest.mark.parametrize("headers", [{}, as_account(999), {"X-Account-Id": "abc"}])
def test_missing_or_unknown_account_returns_401(client, headers):
    assert client.get("/api/expenses", headers=headers).status_code == 401
    assert client.post("/api/expenses", json=PAYLOAD, headers=headers).status_code == 401


def test_account_id_in_body_is_ignored(client, db):
    response = client.post("/api/expenses", json={**PAYLOAD, "account_id": 2}, headers=as_account(1))
    created = response.json()

    assert db.get(Expense, created["id"]).account_id == 1
    assert client.get("/api/expenses", headers=as_account(2)).json() == []


def test_accounts_list_needs_no_header(client):
    response = client.get("/api/accounts")
    assert response.status_code == 200
    assert [a["id"] for a in response.json()] == [1, 2]


def test_seed_is_idempotent(db):
    db.query(Account).delete()
    db.commit()

    assert seed(db) is True
    assert seed(db) is False
    assert db.scalar(select(func.count()).select_from(Account)) == 2
    assert db.scalar(select(func.count()).select_from(Expense)) == 5
    assert db.get(Expense, 2).amount == Decimal("320.45")


@pytest.mark.parametrize(
    ("overrides", "field", "message"),
    [
        ({"vendor": "   "}, "vendor", "Vendor is required."),
        ({"amount": "-5"}, "amount", "Amount must be greater than 0."),
        ({"amount": "1.005"}, "amount", "Amount can have at most 2 decimal places."),
        ({"amount": "abc"}, "amount", "Amount must be a number."),
        ({"date": "2026-13-01"}, "date", "Date must be a valid date (YYYY-MM-DD)."),
        ({"note": "x" * 501}, "note", "Note must be at most 500 characters."),
    ],
)
def test_validation_errors_have_friendly_messages(client, overrides, field, message):
    response = client.post("/api/expenses", json={**PAYLOAD, **overrides}, headers=as_account(1))

    assert response.status_code == 422
    errors = {e["loc"][-1]: e["msg"] for e in response.json()["detail"]}
    assert errors == {field: message}


def test_missing_fields_are_reported_as_required(client):
    response = client.post("/api/expenses", json={}, headers=as_account(1))

    assert response.status_code == 422
    assert {e["loc"][-1]: e["msg"] for e in response.json()["detail"]} == {
        "date": "Date is required.",
        "vendor": "Vendor is required.",
        "amount": "Amount is required.",
    }


@pytest.mark.parametrize("amount", [10, "12.5", "1e3"])
def test_create_and_update_return_amount_as_stored(client, amount):
    # The response must show the saved DECIMAL(12,2) value, not echo the client's input.
    created = create(client, 1, amount=amount)
    stored = client.get(f"/api/expenses/{created['id']}", headers=as_account(1)).json()["amount"]
    assert created["amount"] == stored

    updated = client.put(
        f"/api/expenses/{created['id']}", json={**PAYLOAD, "amount": amount}, headers=as_account(1)
    ).json()
    assert updated["amount"] == stored
