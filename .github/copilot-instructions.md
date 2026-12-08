# Copilot instructions for A Mano

Read `AGENTS.md` for the full product rules and current implementation status. Use `README.md` for setup and `docs/architecture.md`, `docs/business-rules.md` and `docs/data-model.md` for the documented design. Keep changes consistent with those sources.

## Build, test and lint

Run backend commands from `backend/`:

```sh
uv sync --group dev
uv run ruff check .
uv run mypy app
uv run pytest
uv run pytest tests/test_health.py::test_health_endpoint
uv run pytest tests/test_catalog_inventory.py
uv run pytest tests/test_transactions.py
uv run alembic upgrade head
```

Run frontend commands from `frontend/`:

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm test -- src/App.test.tsx
npm run build
```

The focused test examples use the repository's pytest and Vitest runners; pass a test file or node selector to run a different individual test.

## Architecture

- This is a private monorepo: `frontend/` is a React/strict-TypeScript SPA built with Vite; `backend/` is a FastAPI modular monolith; PostgreSQL is the persistence layer, with SQLAlchemy models and Alembic migrations.
- Backend request flow is API route → service → persistence/model. Keep routes thin, put business rules in services, and validate/serialize API data with Pydantic schemas. Business endpoints use `/api/v1`.
- The frontend talks to the API through `frontend/src/services/api.ts`; React Query manages server state and React Router handles navigation. Do not connect the frontend directly to PostgreSQL.
- Catalog, inventory and transactions span backend models, schemas, API routes and services, plus frontend pages and types. Trace the relevant flow across these layers before changing a contract.

## Repository-specific conventions

- All user-facing content is Spanish (Argentina); use `es-AR`, ARS, and `America/Argentina/Cordoba` for business reporting. Store timestamps in UTC.
- Keep product owner, seller and authenticated operator as separate identities. Owner and category choices come from business records, not hardcoded UI options.
- Use PostgreSQL `NUMERIC` and Python `Decimal` for monetary and inventory quantities; do not use floating-point arithmetic for them. Round monetary totals explicitly to ARS cents.
- Inventory changes must remain auditable through movements; do not silently overwrite stock. Preserve price and transaction history, and archive products instead of deleting historical records. Make related writes transactional.
- Sales and fiado writes must use row locks, idempotency keys and immutable snapshots. Never count a fiado withdrawal as collected revenue or reduce stock twice on settlement.
- Keep bearer-token handling in the shared API service and follow `AGENTS.md` for the current storage behavior. Never move tokens to `localStorage`, cache private API responses, or queue financial/inventory mutations offline.
- The PWA caches only its public static app shell. Preserve the existing light/dark themes and established UI conventions when changing screens.
- Keep `backend/uv.lock` and `frontend/package-lock.json` in sync with dependency changes. CI runs backend Ruff, mypy, Alembic and pytest, and frontend lint, typecheck, tests and build.
