# Café Management System Scope

## Document Control

**Status:** implementation baseline  
**Primary stack:** TypeScript, Node.js, Fastify, PostgreSQL, Prisma, Next.js  
**Initial operating model:** one café, one branch, one source of truth
**Baseline date:** 28 July 2026  
**Decision status:** baseline decisions are fixed unless replaced by an Architecture Decision Record (ADR).

This document owns product scope, business rules, architecture boundaries, and fixed v1 decisions. Current stage status lives in `../current-left.md`; backend task criteria live in `backend-backlog.md`; production readiness lives in `production-gates.md`.

## Executive Summary

The project is an integrated café operations platform with two applications: a public digital menu and one shared POS application. Staff, Manager, and Developer users sign in to the same POS and receive panels and actions according to their server-enforced role. Developer has every Manager capability plus five exclusive inventory analysis views; Manager cannot access those views. Both applications share one backend, one PostgreSQL database, and one set of business rules.

The v1 system is intentionally simple: staff create every order; customers can browse the QR menu but cannot send an order. This lets the first production release concentrate on reliable POS operation, correct prices and payments, and a clean audit trail before customer self-ordering is introduced.

Product goals:

- Keep the menu, POS, and administration data synchronized.
- Make routine staff order entry fast and resistant to mistakes.
- Make prices, discounts, payments, and state changes authoritative on the server.
- Provide useful daily sales and operational reporting without manual reconciliation.
- Remain maintainable by one developer while leaving clear extension points for later features.

v1 success criteria:

- A Staff user can create a table or takeaway order, print a concise bar ticket for preparation, settle selected items with cash, card-terminal, or card-to-card transfer tenders, print a detailed customer receipt, and logically delete an order when required.
- A customer can browse the one public menu at `/menu`. Scanning an eligible-table QR establishes temporary table context, redirects to that same menu, and permits only a waiter-call for that table. They cannot create, submit, pay for, or track an order in v1.
- A product-price change never changes the price on a historical order or receipt.
- A retry cannot create duplicate orders, settlements, or tender records.
- Two simultaneous POS edits do not silently overwrite each other.
- The database can be restored from a tested backup and the application can be rolled back or forward-fixed after a failed release.

## Product Boundaries

Inventory costing operations are available to Managers and Developers before
stock turnover is enabled: they can record purchases, configure recipes, and
calculate product costs. Gross-profit reporting is Developer-only. A Manager
or Developer can permanently enable stock turnover from Café
Settings. Before that point, paid orders still receive theoretical cost
snapshots for gross-profit reporting, but they do not create stock deductions or
pending-consumption work. Only orders created after turnover is enabled are
eligible for stock deductions; earlier orders are never backfilled. Details are
in `inventory-costing.md`.
Packaging stock can be mapped per product to takeaway sales. Cost previews and
gross-profit reports include packaging cost only for takeaway. During order
initialization, staff can open one shared packaging workspace from the product
selection header, regardless of the selected menu category. Packaging is a
café-wide feature and cannot be enabled or removed per category. Staff can
assign one package unit to each selected takeaway product unit, while leaving
other units unpackaged. A packaging line's quantity equals the total quantity
assigned to it, and assignments across packaging lines cannot exceed a menu
item's quantity. New packaging lines use the café-wide price in Settings and
snapshot that price into the order. While editing an open order, staff can
assign packs to any menu item, including items with payment or inventory
history. Staff can change, remove, and later re-add unpaid packs after either
kind of partial payment. Packaging charges with active allocations or inventory
history keep their assignments. Existing order lines retain their saved prices
and names.
Packaging stock cost remains in product COGS. The separate packaging recovery
report, fee attribution, and packaging price-experiment targets remain retired.
Packaging can depend on product quantity; separate takeaway ingredient recipes
can include named reusable preparations such as a wrapped cookie.

| Area           | Baseline decision                                                                                                                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business scope | One café and one branch. Multi-tenant SaaS behavior is outside v1.                                                                                                                                                                     |
| Roles          | Manager, Cashier, Staff, and Developer use one POS application. Cashier inherits Manager capabilities except ingredient final-cost visibility in recipe editing and cost previews, accounting/sales/gross-margin reports, and the Settings workspace. Developer has all Manager capabilities plus exclusive access to inventory overview, sales-channel, peak/contribution, gross-profit, and pricing-experiment views. Manager and Cashier cannot access those five analysis views. |
| Customers      | Customers browse the generic menu anonymously. A table-scoped QR credential asks for a phone number on first use and creates a short table visit that authorizes only a waiter-call; OTP verification is intentionally deferred to a later phase. When Staff, Manager, or Developer explicitly holds an eligible table occupied, that table alone may temporarily bypass customer phone collection for its current QR context; returning it to available clears the bypass. Collected phones are unverified and must not be used for marketing until OTP/consent work is added. There are no order, payment, tracking, loyalty, or marketing capabilities. |
| Currency       | Every amount is an integer count of **Toman**. Floating-point money is forbidden. Verified terminal-boundary conversion is allowed only under ADR 0012; accounting remains integer Toman.                                                                                                                                |
| Time           | Store timestamps in UTC. Display timestamps and calculate calendar-day reports in `Asia/Tehran`.                                                                                                                                       |
| Ordering       | Every v1 order is created by a logged-in Staff user through POS.                                                                                                                                                                       |
| Payments       | Staff record one or more cash, card-terminal, or card-to-card transfer tenders per settlement. A settlement can cover selected order-item quantities or a server-allocated integer Toman amount against the remaining balance; split tender is allowed. Online payments remain excluded. Optional SEP SSP1126 terminal integration is approved under ADR 0012 and ships disabled. |
| Prices         | Each catalog price is already the finished price. There are no taxes or service charges.                                                                                                                                               |
| Receipts       | v1 keeps shared HTML/CSS bar-ticket and customer-receipt documents and sends print jobs from the Windows POS browser through a hidden same-origin iframe and the browser's configured print workflow. Direct USB, raw ESC/POS printer control, and QZ Tray are out of scope. |
| Deployment     | One Iranian VPS hosts one authoritative application/database stack. There is no dual writable cloud/local setup.                                                                                                                       |

User-facing surfaces:

| Surface      | Primary user     | v1 purpose                                                                                                                                                                                                                                                  |
| ------------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Digital Menu | Customer         | Browse the menu, categories, item details, priced item options, current availability, and final Toman prices; from a table-scoped QR context, send a waiter-call. Preparation timing remains internal to POS. No cart submission, payment, or order tracking. |
| Shared POS   | Staff, Manager, Developer | Staff, Manager, and Developer use the shared operational POS according to their permissions. Developer has the full Manager workspace and server-authorized capabilities, plus five exclusive inventory analysis views. Manager retains inventory operations but cannot open those analysis views. |

Explicit non-goals for v1:

- Customer self-ordering, customer carts submitted to the café, table-order authority, guest order tracking, loyalty, wallets, coupons, and marketing automation. The phone-backed customer identity exists only to authorize a table-scoped waiter call and is not order or payment authority; phone verification and marketing consent are deferred.
- Operating-expense/net-profit accounting, supplier accounts, purchase orders,
  dedicated waste entry, historical sales imports, and
  automatic portion-yield conversion. Inventory costing and gross profit are
  approved as a bounded follow-on phase in
  [`inventory-costing.md`](inventory-costing.md).
- Reservations, multi-branch management, multi-tenancy, franchise reporting, and third-party delivery synchronization.
- Online payments, automatic refunds, and accounting integrations. Direct card-terminal control is limited to the approved optional SEP SSP1126 bridge in ADR 0012.
- Tax, VAT, service-charge, or item-level tax calculation.
- Full offline synchronization, a café-local authoritative server, or conflict resolution between two writable databases.
- Native mobile apps, advanced forecasting, multi-printer routing beyond the locally selected Windows queue, and a CDN requirement.

Scope rule: a future feature may influence a clean module boundary, but it must not add tables, abstractions, services, or infrastructure to v1 unless a current v1 use case needs it.

Approved follow-on: staff consumption is recorded as a staff benefit or expense,
without treating it as cash, card, or transfer receipts. Staff can record the
initiator's name, view entries, and add discounts; Managers and Developers can
remove them. Orders explicitly set aside as unpaid release their tables while
retaining their outstanding balances. Accounting details identify payments in
the selected day for orders from earlier days. Delivery status and remaining
acceptance gates are tracked in [`current-left.md`](../current-left.md).

## Actors, Permissions, And Workflows

The POS has four roles. Staff, Manager, Cashier, and Developer use the same operational table dashboard. Cashier receives Manager capabilities except ingredient final-cost inspection, the Settings workspace, and financial or sales reporting. Developer receives all Manager capabilities and five additional inventory analysis views. This is not a separate application or a second implementation of POS business rules.

| Capability                                                                  | Staff | Manager | Developer |
| --------------------------------------------------------------------------- | :---: | :-----: | :-------: |
| Sign in and use POS                                                         |  Yes  |   Yes   |   Yes   |
| Create and edit `OPEN` orders before they are deleted                       |  Yes  |   Yes   |   Yes   |
| Assign or move a table on an open order                                     |  Yes  |   Yes   |   Yes   |
| Record a cash, card-terminal, or card-to-card transfer settlement           |  Yes  |   Yes   |   Yes   |
| Delete an order, including an already-paid order, without a required reason |  Yes  |   Yes   |   Yes   |
| Print/reprint receipts                                                      |  Yes  |   Yes   |   Yes   |
| View and handle active waiter-calls in the shared table dashboard           |  Yes  |   Yes   |   Yes   |
| Browse payment history                                                     |  Yes  |   Yes   |   Yes   |
| View the accounting summary for the applied payment-history filter          |  No   |   Yes   |   Yes   |
| Manage stock items, purchases, recipes, costing, and physical counts         |  No   |   Yes   |    Yes    |
| View inventory history and pending consumption                              |  No   |   Yes   |    Yes    |
| View inventory overview, sales-channel, peak/contribution, gross-profit, and pricing-experiment views |  No | No | Yes |
| Apply an item-level or order-level discount without a required reason while permitted |  Yes  |  Yes  |  Yes  |
| Configure or remove a catalog product sale discount                          |  Yes  |   Yes   |  Yes  |
| Manage categories, products, options, images, prices, and availability      |  Yes  |   Yes   |  Yes  |
| Manage Staff accounts and role assignment                                   |  No   |   Yes   |  Yes  |
| Change café settings, including the settlement-reversal reason policy       |  No   |   Yes   |  Yes  |
| View full audit history                                                      |  No   |   Yes   |  Yes  |
| Correct or reverse a settlement                                             |  Yes  |   Yes   |  Yes  |
| Change whether settlement reversals require a reason                         |  No   |   Yes   |  Yes  |

The Settings workspace, including café settings, table configuration, account
administration, and audit history, is available only to Managers and Developers.
Manager account administration can create either a Staff or Cashier POS account.
Both account types appear in the existing account list and can be updated,
deactivated, and reactivated without changing their assigned role.

Developer receives every Manager workspace and capability, including orders, catalog, payments, accounting, settings, staff administration, audit, and inventory operations. Developer additionally has exclusive access to نمای کلی, فروش کانال‌ها, اوج و مشارکت, سود ناخالص, and آزمایش قیمت‌گذاری in the inventory workspace. Manager retains the inventory management sections but cannot open those five views in the interface; dedicated analysis-report and pricing-experiment API routes enforce the role boundary server-side. Authorization is enforced by routes and service methods, not only by hiding buttons.

v1 staff-created order flow:

1. A Staff user selects the order type: table or takeaway.
2. They add products, options, quantities, and notes in POS.
3. The server validates active, non-archived products in unarchived source categories and available options, and calculates all totals from current catalog data. Active products marked unavailable remain orderable by Staff/Manager in POS; public-menu availability is unchanged.
4. The server creates the order with state `OPEN`, payment status `UNPAID`, and snapshots the item names and finished Toman prices.
5. For each payer checkout, Staff either selects one or more order-item quantities or enters an integer Toman amount up to the remaining balance, then records one or more cash, card-terminal, or card-to-card transfer tenders as one settlement. For amount-based settlement, the server allocates the amount across remaining immutable item snapshots in display order.
6. The payment status is `PARTIALLY_PAID` until active settlements cover every item quantity, then becomes `PAID`. A fully paid order closes immediately: table orders atomically free their table and invalidate its guest context; takeaway orders leave the active POS list.
7. While the order remains `OPEN`, Staff may add new items, increase item quantities, or adjust only unsettled item quantities. Settled item quantities and their posted settlement allocations remain immutable. Adding items to a `PAID` order changes it back to `PARTIALLY_PAID` until the new balance is settled.
8. If the order must be removed from the active table/POS list, Staff chooses `DELETED`. This is a logical deletion; historical financial and audit records remain preserved. No deletion reason is required.

v1 order states:

| State     | Meaning                                                                                                              | Allowed next action                                                                                                                                                                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OPEN`    | Staff has registered the order. Its payment status may be `UNPAID` or `PARTIALLY_PAID`.                              | Update the same order in place by adding items, increasing quantities, adjusting only unsettled quantities, transferring table, or settling selected unallocated item quantities. As a separate action, Staff may mark the order `DELETED`. Settled quantities and posted settlement records are immutable. |
| `CLOSED`  | A final settlement fully paid the order. Table orders have atomically freed their table and invalidated its prior guest context; takeaway orders leave active POS work. | No normal content, table, or payment edits. History, receipts, settlements, and audit records remain available; an audited Manager settlement reversal reopens the order and, for a table order, marks its table occupied again without restoring the invalidated guest context. |
| `DELETED` | The order was removed from active work, with or without settlement. It is never physically erased from the database. | No normal transition. A settlement reversal is an audited Manager action, not a silent rewrite.                                                                                                                                                                                                             |

v1 payment statuses:

| Payment status   | Meaning                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `UNPAID`         | No active settlement has allocated any order-item quantity.                                                 |
| `PARTIALLY_PAID` | One or more item quantities are allocated to active settlements, but one or more remain unsettled.          |
| `PAID`           | Active settlements allocate every order-item quantity and their total equals the final order total exactly. |

`DELETED` does not mean database deletion. A paid order must remain reportable and reconcilable; every deleted order must retain an audit record showing who deleted it and when. A deletion reason is optional and is not required for a paid order.

Future customer table ordering is post-v1 only. When this phase begins, write an ADR and state table before implementation. Customer submission requires dedicated rate limiting, idempotency, table validation, and safe public tokens.

Corrections and exceptional flows:

- The server recalculates totals; the POS never supplies an authoritative total.
- A same-key retry returns the original order/payment result rather than creating another record.
- Each delete action is audited with its actor and timestamp. A deletion reason is optional; Staff, Manager, and Developer have the same authority to delete an order at any payment status. All three roles may reverse an entire posted settlement; a reason is required only when the Manager/Developer-controlled setting `settlementReversalReasonRequired` is enabled. It defaults to off. Settlement corrections never require a reason. Posted tenders and allocations are never edited.
- A stale POS update receives a clear conflict response rather than silently overwriting a newer edit.

## MVP V1 Definition

| Capability             | Required v1 behavior                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation             | Environment validation, database migrations, seed/bootstrap flow, structured errors, request IDs, logging, health/readiness endpoints.                                                                                                                                                                                                                                                                                          |
| Authentication         | Staff, Manager, and Developer login, secure sessions, logout, account deactivation, and role-based authorization.                                                                                                                                                                                                                                                                                                                |
| Catalog                | Categories, products, customer-facing product notes, options, images, display order, Staff-, Manager-, and Developer-controlled product sale discounts, final Toman price, active state, temporary availability, and product preparation-deadline minutes.                                                                                                                                                                                                                        |
| POS order entry        | Table/takeaway orders; quantities, options, notes, server totals, controlled edits while `OPEN`, logical deletion, and order history.                                                                                                                                                                                                                                                                                           |
| Table operations       | Assign, transfer, view active orders with estimated table release time, mark tables occupied or available, receive QR-scan occupancy reminders, and acknowledge/resolve eligible-table waiter-calls by opening the highlighted table in the shared dashboard. No order or table split/merge. |
| Customer menu          | Mobile-first QR menu for browse/search/category filtering, product explanations, priced item options, current availability, final Toman price, and a table-scoped waiter-call action. Product explanations appear in the item detail popup after its options. Preparation deadlines are not displayed to customers. No checkout or order submission.                                                                                                                                                                                                                              |
| Payments               | Per-payer settlements for selected item quantities, each with one or more cash, manual or verified SEP card-terminal, or card-to-card transfer tenders; split tender, item allocation, total-paid calculation, optional card-to-card transfer references, and audit trail. No online payments.                                                                                                                                                  |
| Discounts              | Managers and Developers may configure or remove a fixed or percentage sale discount on a catalog product. Staff, Managers, and Developers may apply a fixed or percentage discount to an order item or whole order without a required reason while settlement immutability permits it. A reason may be recorded optionally. There are no taxes or service charges. |
| Receipts               | Print-friendly HTML has two variants: a concise bar ticket with the order number, local time, table/takeaway context, item quantities, selected options, and notes; and a detailed customer receipt (whole-order or payer-settlement) with item snapshots, Toman totals, tender summary where applicable, order number, and `Asia/Tehran` display time. The bar ticket excludes prices, discounts, totals, and payment details. |
| Reports                | One Manager-and-Developer accounting summary bound to the applied payment-history filter. It defaults to the current `Asia/Tehran` calendar day and supports the same bounded Persian-calendar date/time window. The report window does not limit storage retention.                                                                                                                                                                        |
| Staff, Manager, and Developer capabilities | Role-gated panels/actions in the shared POS for payment history, catalog and price management, catalog sale discounts, settlement corrections, and settlement reversals. |
| Manager capabilities   | Role-gated panels inside the shared POS for accounting summaries, inventory management, product preparation deadlines, an optional café-wide seating limit, availability, Staff accounts, settings, the daily report, and audit log. Developer receives these same capabilities plus the exclusive inventory analysis views. |
| Quality and operations | Critical tests, OpenAPI documentation, Docker deployment, HTTPS, backups, restore test, monitoring, and release rollback/forward-fix.                                                                                                                                                                                                                                                                                           |

Pilot acceptance scenarios:

- Create a normal takeaway order, print its concise bar ticket, settle it with cash, and print its customer receipt.
- Create and transfer a table order, then settle selected items for one payer with both cash and card-terminal tenders.
- Create a table order for multiple customers; print the bar ticket, settle each customer’s selected item quantities separately, including a card-to-card transfer, and print each customer settlement receipt.
- Delete an `UNPAID` order and a `PAID` order; verify that neither is physically removed and both have an actor and timestamp in audit history. Verify that Staff can delete the paid order without providing a reason.
- Change a product price and confirm that an earlier bar ticket and customer receipt remain unchanged.
- Retry an order or settlement request and confirm that only one result exists.
- Use two POS terminals to edit the same `OPEN` order and confirm that stale data receives a conflict response. Confirm that after a partial settlement, new items can be added while settled item quantities and posted settlement records cannot be rewritten.
- Restart the application during a busy workflow and confirm clients recover state from the API.
- Scan an eligible table QR before the table is marked occupied and confirm the shared dashboard shows an occupancy reminder. Mark it occupied, send a waiter-call, confirm the table is highlighted in the dashboard, then open that table to acknowledge and resolve the call without granting the customer order or payment authority.
- Confirm a Manager can open today’s and yesterday’s daily reports while Staff cannot; confirm older orders and payments remain stored and available to authorized history/receipt workflows.
- Restore a backup into a clean environment and run the critical smoke tests.

## Domain Model And Business Rules

| Module     | Owns                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Identity   | Users, credentials, sessions, Manager/Staff/Developer roles, permissions, authentication events.                                         |
| Catalog    | Categories, products and their customer-facing explanatory notes, images, option groups/options, availability, preparation deadlines, and display order.                  |
| Ordering   | Orders, order items, first-entry timestamps, price/preparation snapshots, notes, channel, lifecycle state, payment status, and idempotency.           |
| Tables     | Physical-table order and labels, seating limits, waiter-call eligibility, current occupancy state, QR-scan occupancy reminders, active table estimates, assignment/clearing of active orders, table QR credentials, and waiter-call lifecycle. |
| Payments   | Settlements, tender entries, item-quantity allocations, settlement reversal policy, Tehran-business-day sequential order display numbering, and balance calculation. |
| Inventory  | Stock items with independent, count-based tracking boundaries, explicit purchase-pack conversions, received purchases, moving-average valuations, recipes, product costing, append-only movements, physical counts, and ingredient-level pending order consumption; see [`inventory-costing.md`](inventory-costing.md). |
| Reporting  | Staff, Manager, and Developer payment history; Manager-and-Developer bounded daily accounting; and Developer-only gross-profit, sales-channel, and peak/contribution reports; see [`inventory-costing.md`](inventory-costing.md). |
| Operations | Café settings, audit logs, system health, and operational metadata.                                                           |

Catalog category membership has two kinds. A source category owns each
product's canonical `categoryId`. A promotional category owns no products;
it displays products through explicit category memberships while each product
retains its source category. A product may appear in its source category and in
multiple active promotional categories. Manager catalog edits can create
promotional categories and add or remove their memberships. The public menu
uses the same product and price data in every category listing, so the source
category remains authoritative and promotion membership never copies product
records or pricing. POS includes every unarchived source category; the public
menu includes unarchived source and promotional categories with eligible
products. Promotional categories never appear in POS. Category kind determines
these surfaces, so Managers do not configure POS or menu visibility separately.
Removing either category kind archives it and preserves its history.

Money, pricing, and tax rules:

- The accounting database stores money as signed-safe integer Toman values, never floating-point money. ADR 0012 permits checked conversion at the SEP boundary after unit verification; original integer wire amounts and explicit units may be retained only as terminal evidence, not ledger amounts.
- Product and option prices are final customer prices before any active Manager-configured product sale discount. No tax, VAT, service charge, or tax calculation exists in v1.
- Whenever a catalog sale, item, or order discount is applied, round the resulting discounted final amount to the nearest 1,000 Toman (halfway values round up). Apply this to the amount persisted by the server and shown in POS, receipts, and the public menu. Undiscounted amounts retain their exact Toman value. POS monetary amounts use comma-separated groups of three digits; the public menu retains its compact display in thousands of Toman.
- A product sale discount is configured only by a Manager or Developer and applies to new order-item snapshots only; changing or removing it never changes historical orders. Staff, Manager, and Developer may apply order-item or order-level discounts while the order is open, with an optional reason and subject to settlement immutability.
- The backend is the only authority for unit price, option price, discount, line total, grand total, settlement total, paid total, and balance.
- Each order item stores a snapshot of product name, base price, product preparation-deadline minutes, selected options and their prices, quantity, discount allocation, and final line total.
- Each product has a Manager-configurable preparation deadline in minutes. Order items snapshot this value so old bar tickets and table estimates do not change after catalog edits.
- Each product may have one optional customer-facing explanatory note, editable and removable by a Manager in the POS catalog panel. The public menu includes it in the product detail popup after any option choices. This catalog note is distinct from an order-item preparation note, which Staff write for café preparation and which is never shown on the public menu.
- Historical orders never recalculate from the current catalog. Referenced products are archived, not hard-deleted.
- Rounding and discount allocation rules are tested pure functions before UI work begins.

Payment, deletion, integrity, and audit rules:

- An order has zero or more posted settlements. Each settlement belongs to one payer checkout without creating a customer account or retaining payer identity.
- A settlement selects one or more unallocated order-item quantities or an integer Toman amount up to the remaining balance. The server calculates quantity-based amounts from immutable item snapshots and deterministic discount allocation; amount-based payments are deterministically allocated across remaining item snapshots in display order. An item cannot be over-allocated across active settlements.
- Each settlement has one or more tender records. The supported methods are `CASH`, `CARD_TERMINAL`, and `CARD_TRANSFER`; their amounts must sum exactly to the settlement amount. Manual card-terminal payments store no reconciliation reference. The optional SEP path in ADR 0012 retains authenticated terminal evidence in a dedicated attempt linked to its posted payment; it does not reuse the card-transfer reference. Card-to-card transfer references are optional.
- A settlement request is idempotent as one atomic command. Creating it, inserting tenders and allocations, recalculating the order payment status/balance, incrementing the order version, and writing audit entries occur in one transaction.
- A settlement reversal recalculates the order payment status/balance, increments the order version, and writes its audit entry in one transaction. Staff, Manager, and Developer can reverse a full settlement. Reversal reason is optional by default and becomes required when the Manager/Developer-controlled `settlementReversalReasonRequired` setting is enabled. Correcting a settlement's tender method in POS never requires a reason and retains before/after tender snapshots.
- `settlementReversalReasonRequired` is a Manager-and-Developer café setting, defaults to `false`, and controls only full-settlement reversals; it does not affect tender corrections.
- `UNPAID`, `PARTIALLY_PAID`, and `PAID` are derived from active settlement allocations and persisted on the order for efficient POS reads. When a settlement makes an order `PAID`, the server atomically transitions it to `CLOSED`; for a table order it also marks the table `AVAILABLE`, clears occupancy metadata, invalidates the prior guest context, and resolves any pending waiter call. Overpayment and an unallocated tender balance are forbidden.
- Order content and table assignment can be edited while the order state is `OPEN`. After the first settlement, edits are constrained to adding new items, increasing quantities, adjusting only quantities that have not been allocated to a settlement, item notes for unsettled items, and table transfer. Settled item quantities, posted settlement allocations, tenders, and payer receipts are never rewritten. Order-level discount changes are allowed only before the first settlement because they affect allocation math.
- Posted settlements, tenders, and allocations are not physically deleted. Staff, Managers, and Developers can correct tender methods without a reason, retaining before/after snapshots, or reverse the entire settlement and record a replacement. Reversal requires a reason only when the Manager/Developer-controlled setting is enabled; both actions are audited.
- Marking an order `DELETED` preserves the order, its items, settlements, tenders, reversals, and audit history. Reports can include or exclude deleted orders explicitly; they must never disappear accidentally.
- Database constraints enforce positive quantities, non-negative prices/discounts, valid states, unique identifiers, foreign keys, and required price snapshots.
- Every multi-record order or settlement operation runs in a PostgreSQL transaction.
- An order version field or equivalent compare-and-swap condition prevents lost updates between terminals.
- Idempotency records bind a key to actor/session, operation, request fingerprint, result, and expiration policy. They protect order creation and settlement recording.
- WebSocket notifications occur only after a committed transaction. Reconnecting clients fetch the API state because notifications may be missed.
- Products, categories, users, and tables are deactivated or archived when referenced by history.
- Orders, settlements, tenders, settlement reversals, and audit logs are retained; normal application actions never hard-delete them.
- Audit entries record actor, request ID, operation, entity, safe before/after fields, timestamp, and any provided reason. They exclude passwords, tokens, cookies, and unnecessary personal data.
- Order-create diagnostics correlate the POS-generated request ID with the authenticated actor, channel, requested table UUID, client-displayed table name, and the server-resolved table UUID/name. These fields are operational diagnostics only: the server-resolved table remains authoritative, and diagnostics never log cookies, QR tokens, idempotency keys, item notes, payment references, or raw request bodies.
- A bar ticket is an operational order view: it includes only the order number, `Asia/Tehran` display time, table/takeaway context, item quantities, item and option snapshots, and item notes needed for preparation. It excludes all prices, discounts, totals, payment/settlement details, and audit or staff identity data.
- A customer receipt is a detailed financial view. A whole-order customer receipt shows the order's item snapshots and current active-settlement summary; a payer-settlement customer receipt additionally scopes items and tenders to that settlement. Both retain the established Toman totals, tender summary where applicable, order number, and `Asia/Tehran` display time.

Table timing rules:

- A Manager may enable one café-wide seating-limit minutes value in café settings. When it is not enabled, its value is `null` and POS table timing is not shown or required. When enabled, the positive whole-minute value is stored in configuration/data rather than embedded in POS UI code.
- Active POS table timing reads the current enabled café seating limit. Disabling or changing it affects only the display; it never rewrites historical order/payment data.
- Active catalog option groups are canonical and uniquely named. Their option catalog is defined once; each product explicitly exposes an allowed subset, optional per-product price overrides, and a selection range. Historical order-item option snapshots are immutable even after a group or option is archived.
- An order's estimated preparation minutes are the maximum preparation-deadline snapshot across its order items. This keeps v1 independent of kitchen capacity or station scheduling, which are outside scope.
- A table order's estimated release time is `order.createdAt + tableSeatingLimitSnapshotMinutes + estimatedPreparationMinutes`. The POS table interface can use this server-derived value to show expected table availability.

Waiter-call rules:

- The active POS table order is exactly `1` through `15`. Existing `CafeTable` UUIDs are preserved while the rows are renamed in place: old `کانتر وسط` becomes `5`, old `جگوار` becomes `8`, old `سوشال` becomes `11`, and old `سوشال سوشال` is archived. Tables `1` through `13` each have an independent customer QR credential; tables `14` and `15` have no customer QR. There are no shared QR families or temporary scan-routing assignments. QR eligibility is explicit table data and is independent of waiter-call eligibility.
- The public catalog is always the same `/menu`. Eligible-table QRs point to
  `/t/:token`, which establishes a signed, HttpOnly table context for at most
  12 hours and redirects to `/menu`; every QR resolves directly to the table
  UUID attached to that credential.
- A table has the operational states `AVAILABLE` and `OCCUPIED`. Staff, Manager, and Developer have the same authority to mark either state; the system does not assign acknowledgement or resolution to a particular person.
- When a customer scans an eligible table QR while that table is `AVAILABLE`, the dashboard receives a non-blocking occupancy reminder. The scan does not create an order, change the table to occupied, or expose any customer identity. Staff, Manager, or Developer must explicitly mark the table `OCCUPIED`.
- A waiter-call may be submitted only from an eligible QR context with a remembered customer session and unexpired visit bound to that exact table credential, except while Staff, Manager, or Developer has explicitly held that same table occupied with its temporary OTP-bypass policy enabled. The bypass is table-local, requires the occupied state, creates no customer identity record, and is cleared whenever the table is made available or its context is invalidated. Submission creates or returns that table's one `PENDING` call and highlights the table in the shared POS dashboard.
- Every newly created table or takeaway order receives the next positive integer in one shared `Asia/Tehran` business-day sequence. The sequence restarts at `1` on the next Tehran day, is assigned atomically in the order transaction, and an idempotent replay never consumes another number. UUID remains the durable order identity.
- Opening/clicking the highlighted table in the shared POS acknowledges and resolves the pending call in one staff action, returns the table card to its normal `OCCUPIED` state, and retains the call as history. The acknowledgement/resolution records timestamps but no responsible-user foreign keys.
- The opaque QR credential is stored only as a hash and is never emitted by API,
  audit, application, or proxy logs. The provisioning command intentionally
  writes the usable URL and print artifacts outside version control. Rotation
  is explicit; marking a table `AVAILABLE` invalidates contexts from its prior
  occupancy, and repeated taps are deduplicated by the one-pending-call rule.

## Application Architecture

The system begins as a modular monolith. It keeps feature boundaries and strong transactions without microservice deployment overhead.

```text
 Digital Menu          Shared POS (Staff + Manager panels)
      ↓                              ↓
 Menu Next.js app              POS Next.js app
               ↘              ↙
        Fastify modular monolith (REST + WebSockets)
                         ↓
              PostgreSQL — source of truth
                         ↓
              Product image storage
```

Deployment units:

- One Fastify API process owns business rules, persistence, authentication, OpenAPI, and WebSocket notifications.
- One Next.js menu application provides the anonymous digital menu.
- One separate Next.js POS application provides a single shared shell for Staff, Manager, and Developer. They use the same operational routes and table dashboard; role-gated Manager/Developer routes and panels extend that shell rather than forming another application.
- PostgreSQL is the transactional source of truth.
- Local/self-hosted image storage holds product images; the database stores metadata and references.
- Caddy or Nginx terminates HTTPS and proxies web, API, and WebSocket traffic.
- Redis and background jobs are not required for the first single-instance deployment.

Recommended monorepo shape:

```text
apps/
  api/          # Fastify modular monolith
  web/          # Next.js public digital menu
  pos/          # Next.js shared Staff/Manager POS
packages/
  contracts/    # Zod DTO schemas and API types
  config/       # shared lint, TypeScript, test configuration
  ui/           # add only when reuse exists
```

Keep the existing `apps/web` package as the deployed public-menu application
and add `apps/pos` as a sibling workspace package named `@cafe/pos`. Do not turn
`apps/web` into a container holding nested `menu` and `pos` packages; it is
already an application package and is referenced by the current menu build,
tests, Docker image, and release workflow.

Backend and API rules:

- Do not expose Prisma models as API contracts. API DTO schemas are public contracts; persistence models stay internal to the backend.
- Use feature modules such as `orders`, `catalog`, `payments`, and `identity` with route/controller/service/repository/schema boundaries.
- Use versioned REST endpoints under `/api/v1` and named commands for business actions, such as `record-settlement` and `delete-order`.
- Use consistent pagination, filtering, sorting, error codes, and request IDs.
- Require idempotency keys for order creation and settlement recording.
- Return a conflict response for stale order versions; do not use silent last-write-wins behavior.

Frontend and operational UX:

- Use React, Next.js, TypeScript, Tailwind CSS, TanStack Query, React Hook Form, and Zod.
- Use Zustand only for small transient state such as an unsaved POS draft. Persisted business truth remains on the server.
- The digital menu is mobile-first and browse-only for commerce. It displays final Toman prices, priced item options, and current availability without a customer-facing availability-only toggle or preparation timing, and without exposing checkout, payment, or order-tracking controls. A table-scoped QR context may expose only the waiter-call action.
- The shared POS shows connection state, stale-data conflicts, open/deleted state, `UNPAID`/`PARTIALLY_PAID`/`PAID` status, settlement totals, active waiter-calls, and the actor responsible for privileged actions.
- Staff receipt viewing/printing is an operational order capability. Staff can also use the payment-history browser; neither capability exposes accounting reports or audit search.
- Browser printing is the v1 receipt boundary. Validate the actual café printer and paper size before pilot.

Authentication, authorization, and security:

- Staff, Manager, and Developer use short-lived access tokens with rotated, revocable refresh sessions. Store refresh tokens hashed at rest.
- Use secure HTTP-only cookies where the deployment origin permits, with CSRF protection through SameSite policy, origin checks, and a CSRF token when needed.
- Bootstrap the first Manager as a one-time deployment procedure, never as a permanent public registration route.
- Enforce Staff, Manager, and Developer access to shared POS operations, catalog and price management, payment history, and settlement corrections/reversals server-side. Manager and Developer may also use accounting, inventory-management, user, settings, and full-audit operations. The five inventory analysis views are Developer-only. Hiding panels in the shared POS is not sufficient authorization.
- Require HTTPS, security headers, least-privilege database credentials, secret management, request-size limits, rate-limited login, and safe logging.
- Normal `/menu` browsing is public and read-only. A table QR exchanges once
  for a signed 12-hour HttpOnly context cookie, which grants only the narrowly
  scoped scan reminder and eligible-occupied-table waiter-call capabilities;
  it never grants order, receipt, payment, tracking, or customer identity.
- Uploaded images are type-checked, size-limited, renamed, and never executed.

Reporting and audit:

- The Manager-and-Developer daily accounting summary uses the currently applied, bounded payment-history filter. It defaults to the current `Asia/Tehran` calendar day. Developer-only inventory reports accept bounded arbitrary Persian-calendar date ranges, resolved server-side in `Asia/Tehran`.
- The daily report distinguishes gross item totals, discounts, active settled/paid amounts by payment method, reversed settlements, and logically deleted orders. There are no tax or service-charge fields.
- Gross-profit reporting uses whole-order full-payment recognition, persisted net selling amounts, theoretical COGS snapshots, explicit cost coverage, and inventory-based consumption estimates. Incomplete cost coverage never produces a fabricated full margin.
- Developer sales analytics separates operational order/item-entry time from financial recognition time. New order-item lines record their first entry time; older lines without that value use order creation time and are identified as an approximation. Financial contribution and margin follow the existing recognized-consumption and costing snapshots, with incomplete cost coverage shown explicitly. Reports use `Asia/Tehran` buckets and bounded date ranges. The scheduled opening window is daily 08:00–00:00: hours from 00:00 up to 08:00 are known scheduled closures, and contribution per operating hour uses 16 scheduled hours per matching report date and selected weekday. Recorded sales outside that window remain in the report and are identified as outside scheduled hours.
- Developer pricing experiments compare recorded product/option prices and realized sales using historical order snapshots and recognized costs. They report observational changes and clearly labeled hypothetical price/volume sensitivities. They do not attribute a separate packaging fee, change catalog prices, forecast demand, prove causation, or provide automatic price recommendations. Current RUN Café fixed-cost coverage uses the confirmed monthly amount of 265,000,000 Toman as an explicit assumption. Incomplete variable-cost coverage cannot produce a full contribution, margin, or operating surplus.
- Staff, Manager, and Developer payment history is a separate cursor-paginated operational view over retained settlements and receipts. All three roles may also open and print an individual whole-order or payer-settlement receipt through authorized POS order workflows.
- The applied report window is never a retention policy. Orders, order items, settlements, tenders, reversals, receipts derived from snapshots, and audit records remain in PostgreSQL regardless of age.
- The accounting summary queries transactional tables, is verified against known fixtures, and receives supporting indexes based on measured query plans. Required applied date bounds keep reporting bounded so it cannot degrade POS work.

Inventory costing does not retroactively change historical order costs. Stock
tracking starts when its opening quantity and value are initialized in stock-item
setup, including an explicit zero balance. Later physical counts can adjust only
tracked items. The detailed valuation, recipe resolution, order correction, and
report rules are approved in [`inventory-costing.md`](inventory-costing.md) and
ADR 0011.

## Technology Baseline

| Concern              | Choice                                                 | Boundary                                                                               |
| -------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Language/runtime     | TypeScript on current Active LTS Node.js               | Strict compiler settings; runtime pinned in repository.                                |
| Backend              | Fastify                                                | Plugin-oriented HTTP/WebSocket host with structured logging and validated contracts.   |
| Validation/contracts | Zod plus generated OpenAPI                             | Runtime validation at boundaries; ORM types remain internal.                           |
| Database             | PostgreSQL                                             | Authoritative transactions, constraints, reporting, and concurrency control.           |
| Database toolkit     | Prisma                                                 | Migrations and normal data access; repositories; parameterized raw SQL when justified. |
| Frontend             | React, Next.js, Tailwind CSS                           | One web deployment with separate menu, POS, and Manager routes.                        |
| Client data          | TanStack Query, React Hook Form, Zod, optional Zustand | Server state is not duplicated in a global client store.                               |
| Testing              | Vitest plus browser E2E tooling                        | Real PostgreSQL integration tests and a small critical browser suite.                  |
| Storage              | Self-hosted image storage                              | Product images only; PostgreSQL stores metadata and references.                        |
| Operations           | Docker Compose and Caddy or Nginx                      | Single VPS/app instance initially; Redis/job queue only after measured need.           |

## Final Objective

The first release should be a trustworthy staff-operated café system, not merely a large codebase. It succeeds when the café can use it under real conditions and its order, payment, and operational history remain correct after retries, concurrent edits, price changes, logical deletion, deployments, and restores.

The guiding principle is simple: finish and verify the authoritative backend first, build each interface against its stable contract, and expand only after the existing production path is correct.

## Approved SEP SSP1126 increment (25 October 2026)

[ADR 0012](../adr/0012-sep-ssp1126-local-bridge.md) approves the optional single-terminal Windows bridge, authenticated attempts/results, durable recovery, and audited reconciliation. It remains disabled until browser and financial safety gates pass. Pending or unknown dispatched attempts cannot trigger another charge, post an unverified settlement, close an order, or release its table. Manual/cash/split workflows remain available subject to unresolved-attempt guards. Deployment and real payments require separate explicit authorization.

## POS packaging assignments and shared price — revised 23 November 2026

Expose one packaging chooser in the order-initialization product-selection
header. It must work from every menu category and must not depend on a
category-level packaging toggle or removable category product. Assign one
package unit to each selected takeaway product unit; selecting one of two units
assigns one, and selecting both assigns two. A packaging line may cover
multiple menu-product lines, but its quantity must equal the sum of assigned
units. The API rejects over-assignment and package-line quantity mismatches.
Managers and Developers set one café-wide packaging price in Settings; the
server snapshots that configured Toman amount on each new packaging line.
Existing saved order lines keep their original snapshots. Menu-item eligibility
for packaging is independent of payment and inventory history. Staff can edit
or remove unpaid packs on open orders after quantity- or amount-based payments,
and can add more packs on a later edit. Preserve allocations and inventory
history on the packaging charge itself. Keep the separate packaging recovery
report, fee attribution, and packaging price-experiment targets retired.
Product-based takeaway packaging mappings continue to determine material COGS
and inventory use.
