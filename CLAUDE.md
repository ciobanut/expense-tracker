# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

All required parts are done (backend, tests, Docker, frontend, README). Both optional bonuses are done: CI (`.github/workflows/ci.yml`) and in-UI editing. The source of truth is the task spec `Тестовое задание Junior Full-Stack Developer.pdf` (in Russian, untracked). Re-read it before making scope decisions.

## Backend commands (run from `backend/`)

```bash
uv venv -p 3.12 .venv && uv pip install -p .venv -r requirements.txt
.venv/bin/pytest -q                                  # SQLite, no DB server needed
.venv/bin/pytest tests/test_expenses.py::test_seed_is_idempotent   # single test
TEST_DATABASE_URL=mysql+pymysql://user:pass@host:3306/expenses_test .venv/bin/pytest -q
DATABASE_URL=... .venv/bin/alembic upgrade head      # also: alembic revision -m "..."
DATABASE_URL=... .venv/bin/python -m app.seed
DATABASE_URL=... .venv/bin/uvicorn app.main:app --reload   # Swagger at /docs
```

## Full stack and frontend commands

```bash
cp .env.example .env && docker compose up --build    # app :3471, Swagger :8471/docs
docker compose run --rm backend pytest               # tests in the container (SQLite)
docker compose run --rm backend sh -c 'TEST_DATABASE_URL="${DATABASE_URL}_test" pytest'  # on MariaDB
cd frontend && npm run dev                           # needs backend on localhost:8000 (or BACKEND_URL)
cd frontend && npm run typecheck && npm run lint   # typecheck runs next typegen first
```

## Frontend architecture

- Next.js 16.5 with breaking changes vs. older versions: read `frontend/node_modules/next/dist/docs/` before using Next APIs (see `frontend/AGENTS.md`). Tailwind v4 is loaded via a Turbopack loader (no PostCSS config).
- shadcn/ui preset `base-nova` uses **Base UI** (`@base-ui/react`), not Radix; `cn` comes from the `cn` package. Add components with `npx shadcn@latest add <name>`.
- `lib/api.ts` calls same-origin `/api/*`; `next.config.ts` rewrites it to `BACKEND_URL`, which is read **at build time** (Docker build arg), so changing it needs a rebuild.
- `components/expense-tracker.tsx` owns all state. A result is tagged with the `accountId` it was fetched for, so data from a previous account is never shown; a `version` counter re-fetches after add/edit/delete. Editing reuses `ExpenseForm`: the row's pencil sets `editing`, the form remounts (key) prefilled and sends PUT; switching account or deleting that expense leaves edit mode.

## Backend architecture

- `app/db.py` builds the engine from `DATABASE_URL` at import time; `DbSession` is the per-request session dependency.
- `app/deps.py::get_current_account` is the single isolation gate (`CurrentAccount`). Every expenses endpoint takes it, and `routers/expenses.py::get_own_expense` is the only way to load one expense (filters by `id` and `account_id`).
- `tests/conftest.py` overwrites `DATABASE_URL` with `TEST_DATABASE_URL` (default: temp SQLite file) **before** importing `app`, so tests cannot reach the main DB. Schema via `alembic upgrade head`; each test starts with accounts 1 and 2 and no expenses.
- Amounts are `Decimal` and serialize to JSON as strings (`"1250.00"`).

## Conventions (from the repo owner)

- All code comments, docs, README: **English**.
- Commit messages and PR titles: **Conventional Commits** strictly (`feat(api): add expense update endpoint`, `fix(frontend): ...`, `test: ...`, `chore(docker): ...`).
- UI components: **shadcn/ui** (on Tailwind).

## What we are building

Expense tracker where each account sees and changes only its own data. No login, pagination, filters or deploy. All amounts in USD.

Stack: Python 3.11+, FastAPI, SQLAlchemy 2.x, Alembic, MariaDB (InnoDB), Next.js App Router + TypeScript, Docker Compose.

### Data model

- `accounts(id, name)`
- `expenses(id, account_id, date, vendor, amount, note?)` — `account_id` NOT NULL, FK to `accounts.id`; `amount` is `DECIMAL(12,2)` (never float; use `Decimal` end to end).
- Tables are created **only** by Alembic migrations. Never call `Base.metadata.create_all` in app code.

### API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/accounts` | No header required |
| GET | `/api/expenses` | Current account only, newest first |
| POST | `/api/expenses` | |
| GET/PUT/DELETE | `/api/expenses/{id}` | |

### Account isolation rules (25% of the grade — the core requirement)

1. Current account comes from the `X-Account-Id` header (stand-in for auth).
2. Missing header or non-existent account → `401` on every `/api/expenses*` route. Implement as one shared FastAPI dependency, not per-route checks.
3. Another account's expense on read/update/delete → `404` (indistinguishable from not found). Always query by `id AND account_id`.
4. `account_id` is taken only from the header. Request schemas must not accept it (ignore or forbid extra fields) so it can't be injected via body.
5. Invalid data → `422`: `amount > 0`, `vendor` non-empty (strip whitespace).

### Seed data

Loaded on first start by `python -m app.seed`; it inserts only when the `accounts` table is empty, so re-runs neither duplicate rows nor resurrect deleted expenses. Accounts: `1 Oak Street LLC`, `2 Riverside Homes LLC`. Expenses:

| id | account | date | vendor | amount |
|---|---|---|---|---|
| 1 | 1 | 2026-11-05 | Acme Plumbing | 1250.00 |
| 2 | 1 | 2026-11-10 | City Electric | 320.45 |
| 3 | 1 | 2026-11-15 | GreenLawn Care | 480.00 |
| 4 | 2 | 2026-11-20 | SafeHome Insurance | 2100.00 |
| 5 | 2 | 2026-12-01 | City Electric | 298.10 |

### Tests (pytest, at least these 5)

Create expense → appears in list; list contains only own account's expenses; reading another account's expense → 404; updating and deleting another account's expense → 404 **and the record is unchanged**; negative amount → 422.
Tests must not touch the main DB (see `tests/conftest.py` above). On SQLite, `PRAGMA foreign_keys=ON` is enabled there.

## Agreed design decisions

- SQLAlchemy **sync** (PyMySQL), plain `def` endpoints — no async.
- `account_id` in request body is **ignored** (Pydantic default), not rejected.
- Frontend calls relative `/api/*`; Next.js **rewrites** proxy to the backend (no CORS).
- Frontend data loading: `useEffect` + `fetch` (with `AbortController` on account switch), no SWR/TanStack Query, no Server Actions.

### Frontend

Single page: account switcher, expenses table (date, vendor, amount, note), add-expense form, delete button per row. List refreshes without page reload after switching account, adding and deleting. Must show loading, empty and API-error states. In-UI editing (optional bonus) is implemented.

### Containerization (must work first try on a clean machine with only Docker)

```bash
cp .env.example .env
docker compose up --build
```

- Exactly three services: `db`, `backend`, `frontend`, each app with its own Dockerfile.
- `backend` waits for `db` via `healthcheck` (`depends_on: condition: service_healthy`), then runs `alembic upgrade head`, then the seed, then the server.
- MariaDB data in a named volume (survives `docker compose down`).
- All settings from env vars; commit `.env.example`, never `.env`.

### README must include

Run commands for the app and for tests, the app URL and the Swagger URL (`/docs`).

Optional bonuses (don't affect grading): UI editing, CI running tests.
