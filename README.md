# Expense Tracker

A small expense tracker where each account sees and changes only its own data.

- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.1, Alembic, MariaDB 11 (InnoDB)
- **Frontend:** Next.js 16 (App Router) + TypeScript, Tailwind CSS, shadcn/ui
- **Infrastructure:** Docker Compose (`db`, `backend`, `frontend`)

## Run

Requires only Docker.

```bash
cp .env.example .env
docker compose up --build
```

| What | URL |
|---|---|
| App | http://localhost:3471 |
| Swagger UI | http://localhost:8471/docs |
| OpenAPI schema | http://localhost:8471/openapi.json |

On startup the backend waits for the database healthcheck, runs `alembic upgrade head`, loads the seed data (only into an empty database) and starts the API. Data lives in the `db_data` volume and survives `docker compose down`; use `docker compose down -v` to start from scratch.

If ports 3471 or 8471 are taken, change `FRONTEND_PORT` / `BACKEND_PORT` in `.env`.

## Tests

The tests never touch the main database. By default they run against a throwaway SQLite file:

```bash
docker compose run --rm backend pytest
```

Against a separate MariaDB database (`<MARIADB_DATABASE>_test`, created on the first start of the `db` volume):

```bash
docker compose run --rm backend sh -c 'TEST_DATABASE_URL="${DATABASE_URL}_test" pytest'
```

> The test database is created by `db/init/01-create-test-db.sh`, which MariaDB runs only when the volume is initialized. On a volume created before that script existed, run `docker compose down -v` first.

Locally without Docker (Python 3.11+):

```bash
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/pytest
```

### CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to `main` and on pull requests:

- **backend:** the pytest suite on Python 3.11 and 3.12, against SQLite and against a MariaDB 11 service container;
- **frontend:** `npm run typecheck`, `npm run lint` and `npm run build`.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/api/accounts` | Accounts for the switcher (no header needed) |
| GET | `/api/expenses` | Current account's expenses, newest first |
| POST | `/api/expenses` | Create an expense |
| GET | `/api/expenses/{id}` | Get one expense |
| PUT | `/api/expenses/{id}` | Replace an expense |
| DELETE | `/api/expenses/{id}` | Delete an expense |

Expense body: `{"date": "2026-12-01", "vendor": "City Electric", "amount": "298.10", "note": null}`. Amounts are `DECIMAL(12,2)` in the database and decimal strings in JSON, so cents are never rounded through floats.

### Account isolation

The current account is sent in the `X-Account-Id` header (a simplified stand-in for authentication).

- A single dependency, `get_current_account` (`backend/app/deps.py`), resolves the header. A missing, malformed or unknown account returns **401** on every `/api/expenses` route.
- Single expenses are always loaded with `WHERE id = :id AND account_id = :current` (`get_own_expense` in `backend/app/routers/expenses.py`). Another account's expense returns **404**, the same as a missing one, so its existence is not revealed.
- `account_id` is not part of the request schema; if sent in the body it is ignored. New expenses always belong to the header's account.
- Invalid input returns **422**: `amount` must be > 0 with at most 2 decimals, `vendor` must not be blank.

## Project structure

```
backend/
  app/            FastAPI app: models, schemas, isolation dependency, routers, seed
  alembic/        migrations (the only way tables are created)
  tests/          pytest suite
frontend/
  app/            Next.js App Router entry
  components/     expense tracker page, form, shadcn/ui components
  lib/api.ts      typed API client
db/init/          MariaDB init script (creates the test database)
docker-compose.yml
```

The browser only talks to the frontend: Next.js rewrites `/api/*` to the backend, so no CORS setup is needed.
