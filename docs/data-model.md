# Data Model

## Phase 1 entity

### users

The first Foundation migration creates authentication identities:

- `id`: UUID-like string primary key.
- `email`: unique, normalized identity.
- `password_hash`: Argon2id hash; never a plaintext password.
- `role`: initially `admin`.
- `is_active`: explicit account status.
- `created_at`: UTC database timestamp.

## Phase 2 entities

- `people`: separate owner/seller identities; Abel, Mirna and Gabi are initialized by an explicit idempotent command.
- `categories`: active product categories.
- `products`: owner, category, name, SKU, decimal stock, sale unit and archive status.
- `product_prices`: immutable historical price records.
- `purchases` and `purchase_items`: optional supplier and acquisition cost.
- `inventory_movements`: signed quantities with balance snapshots, actor, reason, source reference and timestamp.

## Future conceptual entities

The complete model is specified in `AGENTS.md`: people, categories, products, price history, inventory movements, purchases, customers, sales, credit withdrawals and settlements, payments, allocations, container types and movements, and later expenses.

## Required invariants

Future migrations must use foreign keys, explicit checks and indexes, preserve historical records and implement financial corrections only as reversals or compensating records. All sale, stock, payment and settlement writes must commit atomically.
