# Business Rules

## Confirmed for Foundation

- Abel is the initial authenticated operator and also acts independently as seller and customer.
- Mirna and Gabi are sellers and product owners but do not initially require authentication.
- Product owners and authenticated operators are distinct concepts.
- ARS is the monetary currency and `es-AR` is the display locale.
- Sales from 00:00 through 01:00 belong to the preceding local business day.
- PWA behavior is online-only; there is no offline transactional synchronization.

## Protected MVP rules

The catalog and transaction rules in `AGENTS.md` remain authoritative. Paid sales and fiados are implemented. A fiado is created from Ventas only for a registered customer, reduces stock once, and records no collected revenue until settlement. The Fiados screen lists customer balances and settles the entire remaining withdrawal using efectivo or transferencia. Its estimated amount uses current product prices at settlement time; the server rejects a confirmation if a price changed after the operator reviewed it.

## Pending approval

- Exact catalog units, prices and opening stock.
- Ice cream and frozen-food ownership.
- Container types, deposits and physical empty-container stock.
- Expense sharing and inventory costing.
- Long-term hosting and deployment providers.
