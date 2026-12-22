# Architecture

## Scope

A Mano is a private mobile-first management application implemented as a Git monorepo. Phase 1 provides only the foundation: local API, database, bearer authentication, responsive shell and PWA shell support.

## Runtime components

- React, strict TypeScript and Vite frontend on port 5173.
- FastAPI modular monolith backend on port 3000.
- PostgreSQL 17 in Docker Compose with a named persistent volume.
- SQLAlchemy synchronous sessions, Alembic migrations and psycopg.
- TanStack Query for server state and React Router for navigation.

## Backend layout

Routes are thin; business rules belong in services and persistence belongs in repositories. Financial and inventory writes use database transactions, row locks and idempotency keys. Sales and fiado withdrawals share the catalog and inventory models; fiado settlements are separate collection records and do not deduct stock again.

## Authentication

The MVP uses expiring JWT bearer tokens. The access token is held in memory by the frontend and never written to localStorage or a private cache. Passwords use Argon2id. Logout is explicit and removes the in-memory token. Local development uses a strict CORS allowlist and bearer authorization headers. Production credentials and token secrets remain environment variables.

Cookies and CSRF are not used. In production, the API should use HTTPS and a same-origin proxy where supported.

## Data and localization

PostgreSQL stores UTC timestamps. The business reporting timezone is `America/Argentina/Cordoba`. Money and quantities use `NUMERIC` and Python `Decimal`; rounding to ARS cents is explicit in financial features.

## PWA

The PWA uses an online-first app-shell cache. Private API responses are never cached, and mutation synchronization is not implemented. Mutations require a confirmed network connection in later user-facing workflows.

## Boundaries

There are no microservices, queues, Redis, Kubernetes or external paid resources in this phase.

## Phase 2 catalog and inventory

Catalog data uses people, categories, products and historical product prices. Ownership remains independent from the authenticated operator. Stock is maintained together with an append-only inventory movement ledger and purchase items. Positive quantities increase stock; insufficient stock is rejected rather than silently allowed.

Money and inventory quantities use PostgreSQL `NUMERIC` and Python `Decimal`.

## Phase 3 sales and fiados

Paid sales are created from Ventas. Fiados are also created there by selecting a registered customer and enabling `Fiar productos`; the request uses the idempotent `/api/v1/credits` endpoint. Fiados are grouped by customer in the Fiados screen and settled as a whole with efectivo or transferencia. Settlement totals use current prices after an explicit confirmation; price changes between review and save are rejected. Stock is reduced only when products are withdrawn, never when the fiado is collected.
