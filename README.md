# A Mano

A Mano is a private, mobile-first management platform for an Argentine neighborhood market.

## Requirements

- Docker with Docker Compose
- Python 3.12
- uv
- Node.js 20 or newer
- npm

## Local setup

1. Copy the environment template:

```sh
cp .env.example .env
```

2. Replace placeholders in `.env`. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for local bootstrapping only. Never commit `.env`.

3. Start PostgreSQL:

```sh
docker compose --env-file .env up -d db
```

4. Initialize the backend:

```sh
cd backend
uv sync --group dev
uv run alembic upgrade head
uv run python bootstrap_admin.py
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 3000
```

5. In another terminal, initialize the frontend:

```sh
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The API is available at `http://localhost:3000` and health is at `/api/v1/health`.

## Environment variables

The backend reads variables from its working directory or `.env` at the repository root depending on launch context. `DATABASE_URL` must point to PostgreSQL 17. `JWT_SECRET` must be unique and at least 32 characters. `CORS_ORIGINS` must list explicit development origins.

## Authentication

Phase 1 uses expiring bearer tokens. Obtain a token with `POST /api/v1/auth/login`, send it as `Authorization: Bearer <token>`, and verify it with `GET /api/v1/auth/me`. Logout removes the frontend's in-memory token.

## Quality checks

Backend:

```sh
cd backend
uv run ruff check .
uv run mypy app
uv run pytest
uv run alembic upgrade head
```

Frontend:

```sh
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

## PWA

The Phase 1 PWA is online-only. It caches static app-shell assets but never caches private API responses or queues mutations offline.

## Scope

No catalog, sales, fiados, container ledger or expense features are implemented in Phase 1. Do not create external resources or deploy the application without approval.

## Phase 2 — Catalog and inventory

Phase 2 provides people, categories, products, price history, purchases and auditable inventory movements. Products require an owner and category, support decimal quantities and never receive invented prices or opening stock.

Initialize the Abel, Mirna and Gabi people records locally:

```sh
cd backend
uv run python bootstrap_people.py
```

Protected API routes:

- `/api/v1/catalog/people`
- `/api/v1/catalog/categories`
- `/api/v1/catalog/products`
- `/api/v1/inventory/prices/{product_id}`
- `/api/v1/inventory/purchases`
- `/api/v1/inventory/movements`

No sales, fiados, container ledger or expense features are implemented in this phase.
