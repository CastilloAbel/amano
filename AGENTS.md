# AGENTS.md — A Mano

## 1. Mission and project status

A Mano is a private, mobile-first management platform for an Argentine neighborhood market selling beverages, produce, ice cream and frozen food. The application manages inventory, sales, customer credit (fiados), returnable containers, purchases, expenses and dashboards.

The project starts from an empty directory. Do not assume any existing implementation. The intended repository name is `amano`; confirm the current directory before renaming anything. The initial operator is Abel. Mirna is another seller and product owner, but does not initially require a login.

All user-facing content MUST be in Spanish (Argentina), including labels, validation messages, errors, dates, accessibility labels and PWA metadata. Source code, identifiers, technical documentation and commits should be in English. Use ARS and `es-AR` formatting; use `America/Argentina/Cordoba` for business reporting and UTC for stored timestamps.

## 1.1 Verified implementation status

Phase 1 is implemented and verified. Phase 2 is implemented in source code and migrations. Product creation, category creation and catalog listing are verified through the HTTP API.

Completed:

- Git monorepo initialized with frontend and backend directories.
- React 19, strict TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query and vite-plugin-pwa.
- FastAPI, uv, SQLAlchemy 2, psycopg, Pydantic 2 and Alembic.
- PostgreSQL 17 in Docker Compose on port 5432 in the local development environment.
- Bearer JWT authentication with Argon2id password hashing.
- Spanish responsive shell, light/dark themes and bottle-and-hand Inicio icon.
- Bearer token restored by `sessionStorage` in `frontend/src/services/api.ts`; do not use `localStorage`.
- Catalog models, schemas, services and protected API routes.
- Catalog and inventory migrations applied.
- Abel and Mirna initialization command implemented.
- Frontend lint, typecheck, tests and production build currently pass.
- Backend Ruff and mypy currently pass.

Phase 2 source locations:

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

### Verified local startup and diagnosis commands

Before changing code, stop existing backend/frontend instances and stop/restart only the component required for diagnosis.

```sh
# Repository root
docker compose up -d db

cd backend
uv sync --group dev
uv run alembic upgrade head
uv run python bootstrap_people.py
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 3000

# Separate terminal
cd frontend
npm ci
npm run dev
```

Before continuing Phase 2, verify:

- `docker ps` shows `amano-db-1` healthy and the expected published port.
- `GET /api/v1/health` returns HTTP 200.
- Login succeeds and protected `/api/v1/auth/me` returns Abel.
- `GET /api/v1/catalog/people` and `/categories` return authenticated JSON.
- `POST /api/v1/catalog/products` is reproduced with synthetic values and visible uvicorn traceback.
- Frontend API calls use `sessionStorage` bearer token and `VITE_API_BASE_URL`.

After resolving the HTTP 500, run backend and frontend quality checks plus an integration test for the POST route.

## 1.2 Resolved continuity issue

The catalog's `GET /api/v1/catalog/products` returned HTTP 500 because `list_products` validated `product.__dict__`, which omitted the required `owner` and `category` relationships. The route now eager-loads those relationships and validates the ORM object; `backend/tests/test_catalog_inventory.py` covers creating a category and product, then reading the product from the catalog.

Do not recreate the PostgreSQL development database while debugging. Archive products through `DELETE /api/v1/catalog/products/{product_id}`; it is logical archival and must preserve historical records.

## 1.3 Implementation decisions already confirmed

- Authentication uses expiring JWT bearer tokens. The frontend stores the token in `sessionStorage` only, never in `localStorage` or private PWA API caches.
- The business palette is sky blue based on primary 50–950 and surface 50–950 in `frontend/src/styles.css`; preserve light and dark themes.
- The brand PWA uses `es-AR` and an online-only app shell. Do not cache private API responses or queue financial mutations offline.
- The Inicio navigation icon is a custom bottle-and-hand SVG in `frontend/src/components/BottleHandIcon.tsx`.
- The local API port is 3000 and the Vite port is 5173.
- PostgreSQL 17 is used by Docker Compose locally on port 5432 in the current environment.
- Abel and Mirna are initialized by `backend/bootstrap_people.py`; it must remain idempotent.
- Development data is synthetic. No real prices, opening stock, SKU, purchase cost or catalog seed is created automatically.
- Product deletion must be logical archival: set `is_active=false` and preserve historical prices, movements and purchases.
- Categories and owners are business records, not hardcoded UI-only choices.

## 2. Architecture and stack

Use a single Git monorepo and a modular monolith backend. Do not introduce microservices, Kubernetes, Redis, queues or paid services without approval.

- Frontend: React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui where useful, React Router, TanStack Query, Recharts, vite-plugin-pwa. Use npm and commit the lockfile.
- Backend: Python 3.12 or a compatible supported version, FastAPI, Pydantic 2, SQLAlchemy 2, psycopg, Alembic, uv. Prefer synchronous database access initially for simplicity. Commit `uv.lock`.
- Database: PostgreSQL, locally via Docker Compose with a named persistent volume. Pin a supported major version compatible with the production provider.
- Quality: Ruff, mypy, pytest, ESLint, Vitest and TypeScript checks. GitHub Actions for CI.
- Production candidates: Vercel for frontend; Render or Koyeb for API; Neon or Supabase for PostgreSQL. Verify current free-tier availability, quotas, inactivity policies, backup options and terms for real business use before selecting providers. Do not assume free hosting is permanent or commercially permitted. No custom domain is required.

```text
amano/
  AGENTS.md
  README.md
  .gitignore
  .env.example
  compose.yaml
  frontend/
    src/{components,features,pages,hooks,services,types}/
    public/
  backend/
    app/{api,core,models,schemas,repositories,services}/
    app/main.py
    migrations/
    tests/
    pyproject.toml
    Dockerfile
  docs/{architecture.md,business-rules.md,data-model.md}
  .github/workflows/
```

Keep routes thin, business rules in services and persistence in repositories where useful. Avoid generic abstractions and unnecessary layers. Use `/api/v1` and a health endpoint. Generate OpenAPI from FastAPI. The frontend must never connect directly to PostgreSQL.

## 3. Non-negotiable business rules

### Ownership, sellers and payments

Abel and Mirna own different products. Either can sell any product. Product owner, seller, authenticated operator and payment recipient are distinct concepts. The operator may record a sale performed by another seller. Do not equate seller with logged-in user.

- Abel's products belong financially to Abel, regardless of seller.
- Mirna's products belong financially to Mirna, regardless of seller.
- If Abel sells Mirna's product, he transfers the money to Mirna immediately in the usual workflow.
- If Mirna sells Abel's product, she leaves the money in the cash register or transfers it to Abel.
- Each owner keeps proceeds from their own products.
- A sale can contain products from both owners. Allocate receipts by line ownership; never assign the entire receipt to the seller automatically.
- Record payment method (efectivo, transferencia, otro), actual destination (owner account or cash register), and whether the allocation has been delivered to the owner. Do not claim a transfer occurred without operator confirmation. No banking integration in MVP.
- Cash register custody and beneficial ownership are different. Avoid double-counting internal transfers as revenue.

### Products and inventory

Products have owner, category, name, optional SKU, unit of measure, current selling price, active status and stock tracking. Support units and decimal quantities for produce sold by weight; confirm units per product. Use PostgreSQL NUMERIC and Python Decimal, not floating point, for money and quantities. Serialize decimals safely in the API. Use explicit rounding to ARS cents for monetary totals.

Stock increases with purchases or explicit positive adjustments; decreases when products leave the shop, whether paid or fiado. Returns and corrections use compensating movements. Never silently overwrite inventory. Use an inventory movement ledger with actor, reason, timestamp and source reference. Maintain a stock balance transactionally or derive it from the ledger; do not allow conflicting sources of truth. Default to rejecting insufficient stock, with any exception requiring explicit approved policy. Use transactions and row locks or equivalent concurrency controls. Make retries safe with idempotency keys for financial and stock writes.

Keep price history. Completed paid sales retain unit price, quantity, owner and total snapshots. Price changes never rewrite completed sales. Archive products rather than deleting historical references.

### Fiados

A fiado represents outstanding product quantities, NOT a fixed ARS debt. Customer takes products now and pays the selling price effective at settlement time. Record customer, product, owner snapshot, seller, quantity, withdrawal timestamp and outstanding quantity. A withdrawal reduces inventory exactly once. A settlement never reduces stock again.

Display current estimated debt using current product prices, clearly labeled `Valor estimado al precio actual`. On settlement, calculate the amount on the server using current prices, confirm the total with the operator, then persist immutable price and payment snapshots. If a price changes between preview and confirmation, request a new confirmation. Mark settled only after payment is recorded. Keep withdrawal and settlement history. Support settling selected whole lines in MVP; partial quantities and mixed cash/credit transactions require explicit design approval before implementation. Do not silently convert fiados into fixed monetary debts. Do not count a withdrawal as collected revenue; show withdrawals and collections separately. Preserve owner allocations when settling mixed-owner debts.

### Returnable containers

Track container types independently of beverage products, with optional product-to-container associations. Record customer, container type, quantities lent and returned, and timestamps. A customer may pay for beverages but still owe bottles. Returning a bottle reduces outstanding container quantity, not beverage stock or financial debt. Prevent returns exceeding outstanding quantity unless an explicit correction is recorded. Container deposits, exchanges, compatibility between brands and physical empty-container inventory require confirmation; do not invent charges or policies. MVP tracks customer container obligations.

### Purchases and expenses

Restocking records quantity, owner, date, optional supplier and acquisition cost when known. Never invent cost or margin. General operating expenses (e.g. electricity) are separate from inventory purchases and internal transfers. Expense sharing rules between owners and costing method for profit reports must be confirmed before implementing profit calculations. Avoid double-counting purchases as operating expenses.

### Reporting

Report paid sales and fiado settlements as collected revenue on their payment dates, separately from product withdrawals, outstanding fiados and internal transfers. Provide owner and seller filters. Daily, weekly and monthly ranges use local business time; default calendar day and Monday-start week until the owner confirms whether sales from midnight to 01:00 belong to the preceding business day. Clearly label revenue, estimated debt, expenses and quantities. Do not label revenue as profit.

## 4. Initial catalog (development seed)

Seed only when explicitly requested or via a documented idempotent command. Do not invent prices, opening stock, barcodes, purchase costs or container associations. Products missing prices cannot be sold; missing opening stock must be initialized before sale. Do not create production users with default passwords.

Mirna:
- Verdulería: tomate, papa, zanahoria, lechuga, repollo, acelga, huevos, banana, manzana, naranja, mandarina, remolacha, perejil, cebolla, cebolla de verdeo, apio, rúcula.
- Bebidas: Baggio 250 cc, Brahma lata 475 cc.

Abel:
- Coca-Cola 2,5 L, Coca-Cola lata, Brahma 1 L, Doble Cola 3 L, Secco 3 L, Speed 475 cc, Monster 475 cc, Vodka Bols, Ron Cayman, Vodka Skyy, Fernet Branca 1 L, Vino Toro tetrabrik, agua saborizada Biofresh.

Additional categories: Helados, Congelados, Envases. Grido ice cream and frozen milanesas are known business categories, but exact products, units and owners are unconfirmed. Do not seed invented variants.

## 5. Conceptual data model

Document an ER diagram and constraints before implementing migrations. Suggested entities (names may evolve with documented rationale):

- `users`: authentication identity, active status, role, optional seller link.
- `people`: Abel, Mirna; referenced independently as owners and sellers.
- `categories`, `products`, `product_prices`: catalog and price history.
- `inventory_movements`: signed quantity, product, reason, source, actor and timestamp; optional transactional balance.
- `purchases`, `purchase_items`: restocking and acquisition cost.
- `customers`: display name, optional contact and notes; avoid unnecessary personal data.
- `sales`, `sale_items`: paid sales, seller/operator and immutable line snapshots.
- `credit_withdrawals`, `credit_items`: customer product obligations and outstanding quantities.
- `credit_settlements`, `credit_settlement_items`: paid quantities, settlement prices and links to original obligations.
- `payments`, `payment_allocations`: actual receipts, owner allocations, custody and delivery status; link to the relevant sale or settlement with enforced integrity.
- `container_types`, `product_container_types`, `container_movements`: independent customer container ledger.
- `expenses`: later phase; owner or shared allocation only after rules are agreed.

Use foreign keys, unique constraints, check constraints and indexes for owner, product, customer, status and date queries. Historical records must not be cascade-deleted. Financial corrections use explicit reversals or compensating records, with audit metadata. Enforce all invariants on the backend, not just the UI. All stock and financial writes belonging to one operation must commit or roll back together.

## 6. Mobile-first UX and PWA

Use brand name `A Mano`. Suggested visual direction: clean, warm, orange accent; this is a provisional design choice. Prioritize fast one-handed use at the counter, large touch targets (at least 44 CSS px), accessible contrast, readable typography and no horizontal scrolling. Test iOS Safari, Android Chrome and desktop layouts. Respect safe areas and mobile keyboard behavior.

Suggested bottom navigation: `Inicio`, `Ventas`, `Stock`, `Fiados`, `Más`. Under Más: `Productos`, `Clientes`, `Envases`, `Compras`, `Gastos` (when implemented), `Configuración`. Use Spanish search, product owner indicators, quantity controls, clear totals and confirmation for consequential actions. Avoid exposing unimplemented features as working screens.

Required screens: login; dashboard; product list/create/edit/price; inventory and restock; new sale and sale history; customer list and fiado details/settlement; container lending/return. Dashboard shows today's collections, sales by owner, low stock and outstanding fiados; add date range charts later.

PWA: manifest with Spanish name, standalone display, start URL, suitable 192/512 and maskable icons, theme colors and HTTPS. Document iOS Add to Home Screen and Android installation. Cache only public static assets/app shell initially. Do not cache private API responses or queue financial writes offline. Show clear offline state and disable mutations without a confirmed connection. Never report a sale saved until the server confirms it. Handle service worker updates without losing active forms. Offline transactional synchronization is outside MVP.

## 7. Security, privacy and deployment

This is a private business application, not a public storefront. Require authentication and authorization on every business endpoint. Initially one administrator account; no public registration. Keep seller identities independent of accounts. Use established authentication libraries, secure password hashing (Argon2id), expiring sessions or tokens, login rate limiting and explicit logout. Before implementation, document the chosen session strategy, CSRF protections if cookies are used, and cross-origin behavior for iOS and Android PWA. Prefer a same-origin API proxy if supported; otherwise use strict explicit CORS origins. Do not use wildcard credentialed CORS or store long-lived credentials in localStorage.

Use environment variables for secrets; `.env.example` contains placeholders only. Never commit passwords, database URLs with credentials, tokens, real customer data or production exports. Do not expose the database to the frontend. Use TLS for remote connections and least-privilege database credentials. Avoid logging personal data or credentials. Use synthetic test data. Keep API docs protected or disabled in production as appropriate.

Frontend deploy root: `frontend/`; backend deploy root: `backend/`. Bind API to provider-required host and port. Keep production database external and persistent; never rely on ephemeral backend disk. Run Alembic migrations once per release via a controlled step, not independently in every worker. Verify backup and restore before real use; document a periodic encrypted PostgreSQL export procedure if provider backups are insufficient. Free services may sleep or impose quotas; handle slow startup gracefully. Do not deploy or create external resources without owner approval.

## 8. Development and agent workflow

1. Inspect the repository, existing instructions, git status and relevant files before editing.
2. For an empty repository, first propose a short implementation plan and document architectural decisions and unresolved business rules. Initialize only the requested phase; do not build the entire product at once.
3. Work in small, reviewable increments. Keep dependencies minimal and pin/lock them. Use current compatible stable releases after checking official documentation when necessary.
4. Implement database migrations, service logic, API contracts, UI and tests together for each vertical feature. Do not use fake data as a substitute for a completed backend integration.
5. Run relevant lint, type checks, tests and builds. Report exact commands and actual results; never claim checks passed if not executed.
6. Update README with reproducible setup commands and `.env.example` when configuration changes. Update business rules and architecture docs when decisions change.
7. Do not overwrite unrelated user changes, run destructive migrations, reset databases, force push, commit, push, deploy or expose secrets without explicit authorization. Never use production data for tests.
8. Ask focused questions when an unresolved business rule affects financial correctness; otherwise use documented reversible defaults. Explain assumptions, tradeoffs and blockers in the completion summary.

Suggested local commands after scaffolding (adapt to actual project):

```sh
docker compose up -d db
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
# In a separate terminal, from repository root:
cd frontend
npm ci
npm run dev
```

CI should run backend Ruff, mypy and pytest against an isolated PostgreSQL service; frontend ESLint, TypeScript checks, Vitest and production build. Test migrations from an empty database. Do not use SQLite as a substitute for PostgreSQL integration tests.

## 9. Delivery roadmap and acceptance criteria

### Phase 1 — Foundation
Initialize monorepo, frontend, API, Docker PostgreSQL, migrations, authentication, documentation and CI. Acceptance: local setup reproducible; API health and DB connectivity work; protected endpoints reject unauthenticated requests; Spanish responsive shell builds.

### Phase 2 — Catalog and inventory
Implement owners/sellers, categories, products, price history, opening stock, restocking and movement history. Acceptance: both catalogs can be entered, price changes are historical, decimal quantities work, and stock changes have auditable reasons.

### Phase 3 — Paid sales (first deployable MVP)
Implement multi-line sales, seller selection, owner allocations, payment destinations and history. Add basic daily/weekly/monthly totals. Acceptance: a mixed-owner sale records correct totals and reduces stock once; failed transactions roll back; duplicate submission cannot duplicate a sale; historical prices remain unchanged. Deploy only after authentication, HTTPS and backup procedure are verified.

### Phase 4 — Fiados and containers
Implement customers, product withdrawals, current-price estimates, settlement and independent container ledger. Acceptance: price changes affect open fiados but not settled payments; settlement does not change inventory; owner allocation is correct; beverage payment does not settle container obligations; returns are auditable.

### Phase 5 — Dashboard and PWA polish
Add date filters, owner breakdown, charts, low stock, debt views and installation testing. Basic PWA support may be added earlier for the first deployment. Acceptance: correct local date boundaries, usable iOS/Android layouts, no private offline cache and no false success during network failures.

### Phase 6 — Expenses and improvements
Add operating expenses, supplier details, approved costing/profit rules, additional accounts and permissions as needed. Do not introduce these ahead of core MVP unless requested.

## 10. Mandatory test scenarios

- All four combinations of seller and product owner.
- Mixed-owner sale and owner-specific payment allocation; internal transfer is not additional revenue.
- Decimal produce quantity and exact monetary rounding.
- Insufficient stock, concurrent sale attempts, rollback and duplicate submission.
- Price update does not change completed sale history.
- Fiado withdrawal reduces stock once; price increase/decrease changes estimated debt; settlement uses confirmed current price and does not reduce stock again.
- Repeated settlement is rejected; settled records retain original settlement price.
- Paid beverage with outstanding bottle; partial bottle return; excessive return rejected.
- Local day/week/month boundaries and distinction between withdrawals and collections.
- Unauthorized access rejected; archived products remain visible in history.
- Mobile sale flow, PWA installation and offline mutation prevention.

## 11. Open decisions requiring owner confirmation

- Exact selling units, prices, opening stock and acquisition costs for each product.
- Ownership of ice cream and frozen foods; whether a single SKU can have stock owned by both people.
- Whether midnight–01:00 sales belong to the previous business day.
- Whether fiados permit partial quantities, partial monetary payments, mixed paid/credit baskets or product returns.
- Whether owner transfers are always immediate or may remain pending; whether mixed payment methods are needed.
- Container types, deposits, exchange rules and whether physical empty-container stock is required.
- Expense allocation and inventory costing method for profit reports.
- Final hosting providers and authentication deployment strategy after verifying current limits and terms.

Do not treat these open decisions as confirmed requirements. Use the simplest documented MVP behavior that does not compromise financial integrity.
