# AGENTS.md — A Mano

## 1. Mission and project status

A Mano is a private, mobile-first management platform for an Argentine neighborhood market selling beverages, produce, ice cream and frozen food. The application manages inventory, sales, customer credit (fiados), returnable containers, purchases, expenses and dashboards.

The project starts from an empty directory. Do not assume any existing implementation. The intended repository name is `amano`; confirm the current directory before renaming anything. The initial operator is Abel. Mirna and Gabi are sellers and product owners, but do not initially require login.

All user-facing content MUST be in Spanish (Argentina), including labels, validation messages, errors, dates, accessibility labels and PWA metadata. Source code, identifiers, technical documentation and commits should be in English. Use ARS and `es-AR` formatting; use `America/Argentina/Cordoba` for business reporting and UTC for stored timestamps.

## 1.1 Verified implementation status

Phases 1 and 2 are implemented. Phase 3 paid sales and customer fiados are implemented in source code, migrations and focused tests; container and expense features remain unimplemented.

Completed:

- Git monorepo initialized with frontend and backend directories.
- React 19, strict TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query and vite-plugin-pwa.
- FastAPI, uv, SQLAlchemy 2, psycopg, Pydantic 2 and Alembic.
- PostgreSQL 17 in Docker Compose on port 5432 in the local development environment.
- Bearer JWT authentication with Argon2id password hashing.
- Spanish responsive shell, light/dark themes and bottle-and-hand Inicio icon.
- Bearer token restored by `sessionStorage` in `frontend/src/services/api.ts`; do not use `localStorage`.
- Catalog, inventory, customers, paid sales and fiado migrations and routes implemented.
- Abel, Mirna and Gabi initialization command implemented.
- Frontend lint, typecheck, tests and production build currently pass.
- Backend Ruff and mypy currently pass.

Catalog and inventory source locations:

- `backend/app/models/catalog.py`
- `backend/app/schemas/catalog.py`
- `backend/app/api/catalog.py`
- `backend/app/api/inventory.py`
- `backend/app/services/catalog_service.py`
- `backend/app/services/inventory_service.py`
- `backend/migrations/versions/20261130_0002_catalog_inventory.py`
- `frontend/src/pages/CatalogPage.tsx`
- `frontend/src/pages/InventoryPage.tsx`
- `frontend/src/types/catalog.ts`

Transactions and fiado source locations:

- `backend/app/models/transactions.py`
- `backend/app/schemas/transactions.py`
- `backend/app/api/transactions.py`
- `backend/app/services/transaction_service.py`
- `backend/migrations/versions/20261203_0003_sales_and_credits.py`
- `backend/tests/test_transactions.py`
- `frontend/src/pages/SalesPage.tsx`
- `frontend/src/pages/CreditsPage.tsx`
- `frontend/src/pages/CustomersPage.tsx`
- `frontend/src/types/transactions.ts`

### Implementation facts to preserve

- `POST /api/v1/sales`, `POST /api/v1/credits` and `POST /api/v1/credits/{withdrawal_id}/settlements` require `Idempotency-Key` headers.
- Sale and settlement writes preserve immutable line snapshots and owner allocations.
- Fiado withdrawal reduces stock once; settlement changes quantities and collected money but never reduces stock again.
- Create fiados from Ventas only for an existing registered customer; the Fiados screen settles the full remaining withdrawal using efectivo or transferencia.
- Settlement confirmation compares the operator's expected unit price with the server's current price and rejects stale confirmations with HTTP 409.
- Sales and fiados lock products and aggregate requested quantities by product inside the database transaction.
- `frontend/src/pages/SalesPage.tsx` and `frontend/src/pages/CreditsPage.tsx` must not report saved mutations until the API confirms success.
