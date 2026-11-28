# Active delivery — Independent ingredient tracking and component consumption

Approved 27 November 2026. This increment supersedes whole-order all-or-nothing
stock deduction. It is local implementation only; production migration,
inventory reset, release, and stock activation remain separately gated.

- [x] Record the approved tracking, count-boundary, shortage, purchase,
  reversal, and legacy-data policies in planning docs before code changes.
- [x] Add additive schema migrations, normalized consumption components,
  tracking epoch/legacy classification, and shared API contracts.
- [x] Implement independent component deduction, shortage retry, count
  absorption, untracked purchase history, and safe reversal semantics.
- [x] Update affected costing/reporting summaries and Manager inventory APIs.
- [x] Integrate ingredient activation progress, explicit counts, stock states,
  filters, alerts, and component-level shortage reconciliation in POS.
- [x] Add same-stock checkout/backfill and estimate-line merge regressions; pass
  the full isolated API suite and record final inventory response times.
- [x] Complete the 6.2-sol follow-up review after its final merge fixes; the
  Impeccable critique and audit recommendations are implemented.

## Current status

Planning policy and migration cutover rules are recorded. Seven additive
migrations were applied to the authorized local development database
`cafe_management`; no production database or service was changed. The full
isolated API suite passed all 32 test files on `cafe_management_test`; the
migration-upgrade rehearsal also passed. The POS suite passed 297 tests, and
API, POS, and contracts typechecks passed. A later 6.2-sol follow-up found
same-stock recipe-source merging and estimate-line total edge cases. The code
now records recipe source paths, adds only newly resolved source quantities,
keeps legacy same-stock changes incomplete when attribution is ambiguous,
updates a paid component ledger by the resolved delta, and totals only newly
accepted estimate lines. Follow-up fixes now keep takeaway-package provenance
separate when packaging shares stock with a recipe ingredient, preserve exact
frozen unit rates and raw source precision, retry ambiguous legacy items after
a later recipe edit, allow sibling lines to consume stock in one payment
cycle, and count only items/orders actually resolved in costing audit data.
The focused activation suite passed all 30 tests, the direct packaging-merge
regression passed, and the estimate merge unit suite passed both tests. The
final full API suite passed all 32 test files. The six-operation benchmark
records the final run. The final 6.2-sol review found no actionable issues.

The local POS browser review confirmed unknown stock stays distinct from zero,
the guided first-count route opens the per-item activation form, and the form
preserves entered values when order review is blocked. At the user's request,
one stale unpaid order with incomplete costing was logically deleted through
the local order service. A local read-only scan found nine other unpaid and two
partially-paid open orders with incomplete ingredient requirements; any such
order blocks count review. No count was posted. The audit results and
performance measurements are recorded. Final UI polish clarifies
the master order-deduction switch separately from per-item tracking, labels
pre-activation count dates as historical, puts support IDs in lower-emphasis
text, and removes repeated progress metrics. Production release, stock counts,
and café-device acceptance remain gated.

Left: café-device workflow acceptance and any separately authorized
production migration, release, or physical stock activation.

## Production inventory baseline preparation — 28 November 2026

- [x] Inspect the live release, production migration history, inventory
  activation, balances, pending consumptions, protected business records,
  relevant foreign keys, and running services without modifying the database.
- [x] Run the isolated legacy-to-component migration rehearsal. Create a
  protected full production backup and a separate inventory archive; both
  archives passed PostgreSQL archive listing and full decoding checks. Restore
  the full backup into a separate local test database, verify its key record
  counts and migration state, and remove that temporary database.
- [x] Reproduce mixed-epoch gross-margin aggregation in a focused test. The
  local gross-profit report now withholds combined margin and cost totals when
  legacy and current sale costs are mixed, retains revenue, and explains the
  limitation in the POS. The independent-activation API file passed 31 tests,
  the inventory API file passed 78 tests, and the POS inventory-workspace file
  passed 69 tests after this change. API and POS typechecks passed; the full
  API suite passed before this follow-up change.
- [x] Reject pricing experiment comparisons and simulations that mix legacy
  and current cost histories; label legacy-only calculations. The pricing API
  integration file passed 5 tests, and the POS error-message test and
  typecheck passed. These changes are local only.
- [x] Keep operational sales visible in mixed-period sales analytics while
  limiting its financial view to current-period records and marking legacy-only
  views. Suppress the per-hour contribution when its selected hours include
  excluded legacy sales. The sales analytics API and POS files each passed
  3 tests; API and POS typechecks passed.
- [x] Fix and rehearse the retained opening-movement uniqueness constraint.
  All active production ingredients have an old opening movement, and the
  old per-stock index prevents a new nonzero opening count. A local additive
  migration removes that index while retaining per-count-line uniqueness;
  concurrent initialization and the populated migration rehearsal passed.
  Legacy count dates are hidden for ingredients awaiting a new count. The
  independent-activation API file passed 35 tests after these changes.
- [x] Reject stale pre-reset draft counts until they are remeasured and saved;
  show retained legacy counts and movements as old-period history. Focused API
  regressions pass, and the complete POS suite passed 302 tests after these
  changes. The complete API suite passed 32 files; a subsequent mixed-period
  daily-report adjustment passed its focused regression, and 77 affected POS
  tests passed after the accompanying copy changes.
- [x] Recheck the existing checksum mismatch for applied migration
  `20260918143000_add_pos_only_packing_products`. The other 66 production
  migration checksums match the checkout; the differing checkout file also
  matches the active deployment and retained October release. The original
  applied SQL has not yet been recovered. The same exception and a successful
  forward deployment were recorded in `docs/planning/production-gates.md` on
  19 November. Carry the residual uncertainty into the dry run; do not rewrite
  production history.
- [x] Restore the pre-cutover production backup to a separate local test
  database and rehearse all seven pending migrations. All 186 archived
  balances matched their original values and tracking timestamps, current
  balances were uninitialized, legacy consumptions were retained, and
  protected record counts and the unreversed settlement total matched. The
  temporary database was removed. The known historical checksum exception was
  disclosed and was not changed.
- [x] Build and hash-verify local candidate
  `cafe-inventory-20261128-c22bbcee38af`. Its extracted API, matching
  contracts, and POS started against a separate temporary local database;
  all 74 migrations applied, API readiness and POS returned 200, auth returned
  401, and the POS release endpoint reported the candidate ID with no-store.
  The temporary runtime and database were removed. Node version, lockfile,
  and API/POS/contracts package manifests match the live VPS. The archive
  and all 372 payload hashes were verified in a protected VPS staging
  directory; it has not been activated or approved.
- [x] Rehearse a database read-only maintenance fence in an isolated local
  database. Existing sessions retained write access until terminated; new SQL
  and Prisma writes were blocked. Prisma applied all 74 migrations only when
  the connection URL included the explicit read-write option. Resetting the
  database setting restored read-write for new sessions. The reusable rehearsal
  is `apps/api/test/verify-cutover-fence.ts`. The production API role is a
  superuser, so this fence is an operational control, not a security boundary.
- [x] Rehearse one transaction-preserving recovery path on synthetic local
  data: a sale and settlement survived a later fence and an audited physical
  recount corrected stock. Arbitrary schema or historical-cost corruption
  still requires a separately reviewed correction; the old runtime must not
  be restarted against the reset database.
- [x] Implement the user's chosen open-order treatment: keep the pre-epoch
  cutoff and orders open; exclude older orders from count review and warn that
  later preparation requires another count. A database regression confirms
  older unpaid and partially paid orders do not deduct after settlement, and
  current-epoch incomplete costing still blocks a count. All 72 POS workspace
  tests pass. Do not close or delete orders as part of the reset.
- [x] Build and stage replacement candidate
  `cafe-inventory-20261128-a61ff3f336c7`; all 373 files matched its manifest on
  the VPS. Its isolated API/POS smoke test and 74 migrations passed. The earlier
  `cafe-inventory-20261128-c22bbcee38af` artifact is superseded and must not be
  activated. The replacement remains staged and inactive.
- [x] The user approved the dry-run report on 28 November 2026. The candidate
  archive and local source fingerprint were reverified after approval.
- [x] On 28 November the user approved the dry run and confirmed the maintenance
  window. Fresh fenced full and inventory backups were decoded; the full backup
  was restored into an isolated local database and matched all 33 captured table
  counts and both financial controls. Seven forward migrations completed.
- [x] The new epoch began at `2026-11-28T16:10:06.856Z`. All 186 prior balances
  matched the fenced archive and all 88 active ingredients were uninitialized.
  The installed API's read-only stock-list function returned unknown quantity,
  value and last verification for all 88 active ingredients.
  All 1,224 prior consumptions, including 146 pending, were marked legacy;
  protected counts and financial controls matched at the fenced boundary.
- [x] Activated `cafe-inventory-20261128-a61ff3f336c7`; all 373 runtime files
  matched the manifest. Direct and public API/POS/menu probes and the POS proxy
  passed. The user reports that café-device order entry, a real payment and
  receipt printing work. A later read-only database check independently found a
  new order and unreversed settlement after reopening, with no new inventory
  movement while all active ingredients remained uninitialized. Complete suites
  passed 375 API and 303 POS tests.
- Left: management should register each physical opening count independently.
  Pre-epoch open orders remain ineligible for new-period deductions; recount
  affected ingredients if those orders are prepared after their counts. Keep
  the verified boundary backups and use forward repair or a targeted recount
  for later issues without overwriting intervening sales.

## Coordinated follow-up release — mixed-period safeguards (28 November 2026)

- [x] Verify the live release `cafe-inventory-20261128-a61ff3f336c7`, all 74
  migrations current, and API, POS, web, Nginx, public menu, and public POS
  healthy. The opening-movement migration in this checkout is already applied;
  this follow-up requires no production migration, reset, or seed.
- [x] Pass the full isolated API suite, all 303 POS tests, all 46 contracts
  tests, and API/POS/contracts typechecks. Rebuild contracts before runtime
  builds; `git diff --check` passes.
- [x] Commit the release-related source, migration, tests, and documentation
  separately per file. Source commit:
  `6ad7dbc11082a007008ac5861c68f02fa2bed59f`.
- [x] Push all unpublished commits. `origin/main` matches
  `88f350ca8bac5933857902c2947dee03263b2cb7`.
- [x] Build `cafe-inventory-20261128-446f0f2bf090` from source commit
  `446f0f2bf09013726decbef2a432559c294283fd`. Contracts, Prisma client, API,
  and POS production builds passed. The 373-file artifact is 8,943,524 bytes
  with SHA-256
  `dd1b6eb51ef7b1dcadc598fbba62952f21d9775307c7bd3feebd056aeaf5312c`; the POS
  build ID matches and all payload hashes verify. It contains all 74 migrations
  and needs no migration application.
- [x] Capture pre-release PostgreSQL 17.11 backup
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-inventory-20261128-446f0f2bf090.dump`
  (479 archive entries; full decode passed; SHA-256
  `b0035945d396675586401771d7e8bede2aba63f9b1c894b02318e0c90eacce7a`) and code
  rollback bundle
  `/opt/cafe-menu-release-backups/rollback-before-cafe-inventory-20261128-446f0f2bf090.tar.gz`
  (374 entries; SHA-256
  `f00bda891b7689f77ba3b1285ce95d004bbb8e51a0a3aad52ca6dc8e1426d7d8`).
- [x] Upload the archive and manifest to
  `/opt/cafe-menu-release-staging/cafe-inventory-20261128-446f0f2bf090/`.
  The remote staged payload matches all 373 manifest hashes and the POS build
  ID; secrets, uploads, `node_modules`, web output, and Next dev/cache files are
  absent. API, contracts, and schema hashes match the active runtime; only POS
  build files differ.
- [x] Activate `cafe-inventory-20261128-446f0f2bf090` at
  `2026-11-28T18:05:21Z`. The direct API readiness endpoint, direct POS page and
  release endpoint, public `/pos/release`, `/pos`, `/menu`, and
  `/pos/api/v1/health/ready` return HTTP 200. The public release response has
  `private, no-store, max-age=0`; all 10 referenced POS static assets return
  HTTP 200. The direct and public release IDs and POS `.next/BUILD_ID` match.
- [x] Reverify all 373 staged and active payload files against their SHA-256
  manifest entries. The active manifest now identifies this release and its
  previous release. All four services are active with zero restarts, and the
  POS error log is empty for the 10-minute post-activation window.
- [x] Production had all 74 migrations current before activation. This artifact
  has no schema change or new migrations; none were applied, and no database
  reset or seed ran. The verified PostgreSQL backup and rollback archive are
  recorded in the active manifest and retained. The independent inventory
  boundary archives remain protected.
- [x] Preserve VPS uploads: `apps/api/data/product-images` remains at 32 files
  / 5,759,237 bytes with tree SHA-256
  `095ef326e10251e3b8f228b7d1f9dd5c20ec765dae5a40e330a2d8ebc6d8366c`.
- Left: verify the mixed-period inventory and cashier workflows in an
  authenticated café POS browser/device. This hardware and user-workflow
  acceptance remains separate from the deployment and health checks above.

## Local POS follow-up — recipe picker cleanup (26 November 2026)

- [x] Hide generated option-ID and base markers in recipe picker labels while
  preserving internal recipe names for stable uniqueness.
- [x] Include recipe-to-menu-product links in the inventory recipe read and
  omit recipes linked only to inactive/archived products from ingredient
  selectors. Standalone reusable recipes and recipes linked to active products
  remain selectable.
- Left: focused local regression and browser acceptance. The VPS has not been
  deployed from this change.

## Local delivery — stock-count quantities and purchase item selection (26 November 2026)

- [x] Refresh the displayed stock quantity and untouched count inputs after a
  physical count is posted. Preserve observations already entered in the form
  and explain where to post a saved draft.
- [x] Keep a fully typed purchase item selected when its name uniquely matches
  an active stock item and the user moves to the next field.
- [x] Pass all 293 POS tests, POS typecheck, and 69 isolated inventory API tests.
  In authenticated local POS at `http://localhost:3002/pos` (658 × 584), verify
  that posting the test count changes the displayed quantity from 100 to 80.5 g
  in both the count form and stock list. Verify that the purchase item and its
  units stay selected after tabbing out. Archive the dedicated local test item.
- Left: café-device verification.

## Production activation — coordinated application release (25 November 2026)

- [x] Publish the tracked application and operations changes on `main` in
  separate per-file commits. Release source commit:
  `b73c211ea8c066d65ff294045d766e21be211616`.
- [x] Build and activate release `cafe-20261125-0737cb8`. The matched API,
  contracts, web, and POS runtime artifact contains 629 manifested files and
  has SHA-256
  `1becdce8f97c93bfe153e274ac7147d7e3e9e3a1190884f6b0c0b1381e0d8273`.
- [x] Validate PostgreSQL 17 backup, code rollback, and Nginx backups before
  deployment. Apply the five reviewed forward migrations with
  `prisma migrate deploy`; the database is current at 67 migrations. No reset
  or seed ran. Orders were 5,074 before migration and 5,075 after activation
  while the café continued operating; settlement, packaging-assignment, and
  settings counts stayed at 5,055, 85, and 1.
- [x] Activate API, POS, web, and Nginx. The direct and public POS release
  endpoints report the matching ID; API readiness, menu, POS, public-menu API,
  auth, QR, canonical/legacy image, cache, static-asset, and ACME origin probes
  pass. All 629 active runtime files match the release manifest.
- [x] Preserve production uploads: 32 files / 5,759,237 bytes, with unchanged
  tree SHA-256
  `63b3456041b0d9447b6035b5082522c6513e400625baf0f75a7d908be247d0e3`.
- Left: authenticated POS-browser and café-device acceptance for packaging,
  costing, inventory, and purchase workflows; touch behavior and receipt
  printing. ArvanCloud proxy/DNS activation and edge checks remain separate.

## Production delivery — purchase-oriented inventory item setup (24 November 2026)

- [x] Redesign stock-item creation and editing into ingredient identification,
  purchase-package configuration, and opening-stock entry.
- [x] Persist a reference purchase conversion, package quantity, and price;
  calculate opening quantity/value on the server and use the reference in new
  purchase drafts without changing tracked stock or past purchase records.
- [x] Cover package and direct entry, unit conversion, rounding, zero stock,
  incomplete setup, existing-item edits, and purchase-factor compatibility.
- [x] Deploy the purchase-reference migration
  `20261124100000_stock_reference_purchase` with the coordinated release.
- Left: verify package-based and direct purchase workflows in the authenticated
  POS browser and on the café device.

## Production operations — ArvanCloud CDN origin preparation (24 November 2026)

- [x] Back up the production `/etc/nginx` tree before changes and verify the
  archive. Inspect the active vhost, live routing, response headers, Certbot
  renewal config, certificate SANs, and timer.
- [x] Make POS HTML, POS APIs, root APIs, customer context/actions, QR exchange,
  redirects, and other dynamic responses private/no-store at Nginx. Hide
  upstream `Cache-Control` on those paths so each response has one policy.
- [x] Preserve cache headers for validated public product images and
  fingerprinted Next.js assets. Keep the QR correlation cookie, auth cookies,
  existing upstream paths, analytics, and service processes intact.
- [x] Trust only the current official ArvanCloud IPv4 proxy ranges and its
  `ar-real-ip` header. Normalize forwarded IP headers sent to upstreams so
  arbitrary client-supplied `X-Forwarded-For` values are not retained.
- [x] Add a no-store HTTP-01 webroot location and reconfigure Certbot to use it.
  The Certbot staging reconfiguration succeeded for both current certificate
  names. The live certificate serial, SANs, and expiry remain unchanged.
- [x] Run `nginx -t`, gracefully reload Nginx, and probe origin menu, POS,
  release, authentication, customer, QR, image, static-asset, and ACME paths.
  Nginx remains active with zero restarts; application services were not
  restarted.
- Left: after Arvan proxy activation, verify edge TLS,
  forwarded-client-IP behavior, image cache rules, WebSocket/long-poll
  behavior, and CDN-mediated ACME pass-through. Proxy and DNS activation were
  not part of this task. Removing `www` from the certificate requires separate
  approval.

## Phase 1 — source publication and local release preparation (19 November 2026)

- [x] Publish the current API, contracts, POS, and documentation changes on
  `main` in per-file commits, including the terminal-payment test correction.
- [x] Verify the full API suite (30 files / 288 tests), full POS suite
  (35 files / 270 tests), contracts suite (10 files / 32 tests), all workspace
  typechecks, and all 62 migration checks against the isolated local test DB.
- [x] Build and checksum the coordinated API/contracts/POS release artifact
  locally with its matching release ID and Debian Prisma engine. Production
  activation and recovery are completed in Phase 3 below. Café-device, browser,
  and receipt-printer acceptance remains open.

## Phase 3 — VPS activation and release recovery record (19 November 2026)

- [x] Activate `cafe-20261119-5d71c8e` from source commit
  `5d71c8e09f150c1944a990b1b69b5e0fd58fb274`; record artifact, database backup,
  rollback archive, migration status, service state, route probes, and image
  preservation in [`production-gates.md`](planning/production-gates.md).
- [x] Confirm the production schema remains current at 62 migrations with no
  migration applied by this release. API/POS/web/Nginx are active; public and
  direct readiness, menu, POS, and release-identity probes pass.
- [x] Verify the new pre-release database dump and code rollback archive before
  removing the superseded backup pair. Retain the separate packaging assignment
  recovery input. Product-image storage is unchanged.
- Left: authenticated POS-browser, café-device, touch, and receipt-printer
  acceptance.

## Active follow-up — shared order packaging and configurable price (23 November 2026)

- [x] Create the session branch `feat/packaging` in the existing checkout.
- [x] Revise the approved scope: one order-header chooser works across menu
  categories; the feature is not controlled by category-level packaging
  products or toggles. Managers and Developers configure one café-wide price.
- [x] Keep the chooser in the product-selection header and make it
  category-independent. Hide its internal rows from menu editing and reject
  per-category catalog removal of the shared feature.
- [x] Add the café-wide packaging price to settings storage, API contracts and
  Manager Settings. Apply it to new packaging lines on the server and preserve
  order-line price snapshots.
- [x] Apply `20261118160000_retire_packaging_fee_sales`,
  `20261119120000_restore_order_packaging_assignments`, and
  `20261123120000_shared_packaging_price` to the local development database;
  pass API, contracts, and POS typechecks. The assignment table was recreated
  locally by the earlier lifecycle migrations. The shared-price default is
  20,000 Toman.
- [x] Deploy the shared price with
  `20261123120000_shared_packaging_price`. Production retained 85 packaging
  assignments and one settings row; all 16 internal PACKING products are
  active, available, nonpublic, and unarchived.
- Left: review the resulting order/settings flow in the authenticated POS
  browser and on the café device.

## Completed local delivery — estimated product and side-add-on cost mode (23 November 2026)

- [x] Record the approved cost-mode extension in the inventory-costing and
  backend planning documents before implementation.
- [x] Add independent product and served-alongside estimate modes, preserving
  ingredient configuration across toggles and treating zero as a configured
  value.
- [x] Include saved estimates in paid-order and pending-retry costing, gross
  profit, sales analytics, pricing reports, and cost coverage without creating
  estimated inventory movements. Keep ingredient valuation at full-payment
  moving average and widen persisted order COGS totals to 64-bit integers.
- [x] Add contract, API, and POS regression coverage for missing recipes,
  recipe-based add-ons, weighted products, mode toggles, zero values, snapshot
  history, large totals, and same-product order edits. The isolated test DB has
  all 66 migrations applied. The full API suite, all workspace typechecks,
  contracts tests, and POS suite pass. The migration verifier passed all 66
  migration checks, and the local development database is current at 66
  migrations.
- [x] Complete the Sol 6.2 review. It found no remaining actionable issues
  after regressions for inherited option drafts, quantity changes, duplicate
  line references, new replacement lines, legacy snapshots, and takeaway
  packaging reassignment.
- [x] Preflight production recipe configurations before deployment; found no
  legacy recipe entries with a recipe ID but missing quantity. Deploy the
  estimate-mode code and its forward migrations in release
  `cafe-20261125-0737cb8`; production now reports 67 migrations current.
- Left: verify Manager/Developer costing views and estimate-mode order flows
  in the authenticated POS browser and on the café device.

## Local follow-up — packaging edits on open orders (23 November 2026)

- [x] Let staff edit pack assignments on saved menu items regardless of the
  menu item's settlement or inventory history. Keep protection on paid and
  inventory-recognized packaging charges.
- [x] Add a removal action in the packaging editor and allow staff to re-add
  packs in a later edit after either partial-payment mode.
- [x] Check a partially paid local POS order. Adding two draft packs increased
  the total by 40,000 Toman, removing them restored the total, and reopening
  the chooser made both units selectable again. The browser check used draft
  edits, and API integration checks verified persisted removal and re-addition.
- [x] Pass 98 focused API integration tests and all 275 POS tests. Rerun all 35
  order-desk tests after the final editor adjustment. API, contracts, and POS
  typechecks and `git diff --check` pass.
- [x] Apply an open packaging selection when staff submit a new or edited
  order. Confirming only the packaging step closes that editor and keeps the
  order panel open. The POS typecheck and all 35 order-desk tests pass.
- [x] Commit the follow-up and merge `feat/packaging` into `main`.

## Responsive takeaway panel release — 19 November 2026

- [x] Commit and push the responsive takeaway panel at
  `f4228c901d706e15adbc8c2f578e632ba20f1116`.
- [x] Deploy coordinated API/contracts/POS release
  `cafe-20261119-f4228c9`. Direct and public API readiness, menu, POS, and
  release-identity probes returned HTTP 200. Production remains current at 62
  migrations with no schema change.
- [x] Confirm all services active with zero recorded restarts and the
  product-image storage fingerprint unchanged. Release
  evidence is in [`production-gates.md`](planning/production-gates.md).
- Left: authenticated production POS-browser and café-device acceptance.

## Completed local POS delivery — packaging layout and unpaid takeaway orders (19 November 2026)

- [x] Size the packaging workspace to its content and keep longer item lists
  scrollable. Verify the panel in the browser at 464×584 and 1264×704.
- [x] Let staff send a new takeaway draft or an opened takeaway order to the
  unpaid list with the required customer name.
- [x] Verify that item-quantity and amount-based partial payments can both be
  deferred with only the remaining balance outstanding.
- [x] The focused POS suite passes 33/33; the focused API regression passes
  1/1. API and POS typechecks and `git diff --check` pass. The API test used
  only the isolated `cafe_management_test` database. No migration or production
  change was made.

## Local POS follow-up for the takeaway order panel (19 November 2026)

- [x] Let the open takeaway panel grow with its items, actions, and customer
  name form on narrow or short screens. Keep the item list scrollable in the
  desktop sidebar.
- [x] Inspect the open order at 320 × 568, 464 × 584, 900 × 600, 1264 × 480,
  and 1264 × 704 in the local POS browser. Open and cancel the customer name
  form without changing the order.

## Inventory ingredient deduction concurrency — 19 November 2026

- [x] Reproduced four concurrency failures in PostgreSQL covering lost stock
  updates, cancellation of a just-posted deduction, stale checkout costs, and
  pending orders missed by an overlapping purchase receipt.
- [x] Read checkout balances and costs under the ingredient locks, use those
  locks for restoration, and guard pending status changes before posting or
  cancelling a deduction. Receipt posting sees pending orders committed while
  it waited for stock and still checks the draft version and idempotency key.
- [x] Verified all six new concurrency cases, inventory activation and
  packaging, orders, terminal payments, and the inventory benchmark. The full
  isolated API suite passes 288 tests across 30 files; API typecheck and
  `git diff --check` pass.

## Completed local POS refinement — inventory management workflows (19 November 2026)

- [x] Walk through all six management tabs at desktop and phone widths. Add
  keyboard-searchable purchase items, recipe sources, reusable recipes, and
  the compact menu-product picker. Match Persian and Arabic keyboard variants.
- [x] Group prices, weights, and quantities during entry while preserving
  integer Toman and exact decimal API values.
- [x] Bring saved purchase and count drafts into focus, put matching count
  rows first, and show recorded quantities beside observed values. Correct
  movement filter changes and show grouped values with units.
- [x] Verify the local read, draft-edit, and receipt-review flows in the
  browser. POS typecheck, 47 inventory workspace tests, and
  `git diff --check` pass. Browser verification used unsaved edits.

## POS partial-payment settlement panel — 19 November 2026

- [x] Keep valid underpayments submit-ready, ask for confirmation, and record
  the received amount through the existing amount-allocation path. The order
  balance and `PARTIALLY_PAID` status update remain server-owned.
- [x] Keep amount-partially-paid orders UI-only: show the overall
  «مانده‌ی پرداخت» amount, without the amount-mode toggle, helper copy, or
  per-item balance rows.
- [x] Previewed the local 420,000 Toman order with 220,000 Toman remaining, then
  previewed a 100,000 Toman tender and its 120,000 Toman post-payment balance.
  Canceled without recording.
- [x] Contracts build, API typecheck, and `git diff --check` pass.
- [x] POS typecheck passes, and the full POS suite passes 270/270 including
  the updated terminal-payment regression test.

## Completed local POS UI refinement — deferred orders (19 November 2026)

- [x] Strengthen deferred-order hierarchy and align its and staff-account menu
  buttons with the order-taking workspace header.
- [x] Review deferred orders, staff account, and order-taking at 658×584; the
  menu button stays at the same upper-left anchor across all three panels.

## Completed delivery — POS inventory theme sync (19 November 2026)

- [x] Add a warm light palette for inventory and preserve its charcoal dark
  palette. Both follow the POS theme attribute set by the hamburger toggle.
- [x] Adapt inventory forms, navigation, tables, status colors and analysis
  charts for both modes. Update the product, design and surface notes.
- [x] Inspect the local inventory panel in light and dark mode. No backend,
  database or business-data changes were made. Automated tests were not run.

## Active follow-up — create Cashier accounts (19 November 2026)

- [x] Extend the existing account form and API to create Cashier accounts
  alongside Staff accounts; show each role in the list and preserve it through
  username/password updates and account status changes.
- [x] Verify cashier creation, listing, sign-in, deactivation/reactivation,
  invalid-role rejection, and Staff authorization. API admin integration tests
  pass 23/23; POS Manager workspace tests pass 26/26. Contracts, API, and POS
  typechecks pass.
- [x] Deployed and verified in Phase 3 below as part of
  `cafe-20261119-7d01337`.

## Completed permission correction — Cashier Settings access (19 November 2026)

- [x] Hide the Settings workspace from Cashier and discard stale saved Settings
  selections on Cashier sign-in. Deny direct Cashier access to café settings,
  table configuration, account administration, and full audit history.
- [x] Preserve Cashier catalog, finance history, and inventory access; expose
  only the turnover-enabled status required by the inventory screen.
- [x] API admin integration passes 24/24; POS role boundary tests pass 38/38.
  Contracts build and API/POS typechecks pass.
- [x] Deployed and verified in Phase 3 below as part of
  `cafe-20261119-7d01337`.

## Active correction — cashier packaging during order initialization (19 November 2026)

- [x] Confirm the earlier `main` implementation: choose a category's active
  `PACKING` catalog product, charge its catalog price, and assign quantities to
  menu items in the order.
- [x] Validate the pre-release database backup with PostgreSQL 17.11: it
  contains 16 `PACKING` products, all active/available and not archived at
  20,000 Toman, plus 8 saved packaging assignments.
- [x] Restore the POS chooser, order API/contracts, and assignment model with
  an additive migration; leave fee/recovery reports and price targets retired.
- [x] Set each packaging line quantity to the selected product-unit total.
  Keep selection optional per unit, default to all still-unpackaged units, and
  reject assignment overcounts or packaging-line quantity mismatches.
- [x] Let staff reopen an editable saved packaging line from the packaging
  panel, change its assigned quantities, and remove it when its count reaches
  zero. Keep assignments tied to settled items locked.
- [x] Review checkout, order edits, reversal, storage, and gross profit.
  Preserve historical order lines and assignments on reopen. Allow unchanged
  legacy charges to retain their original quantities. Include packaging
  charges in gross sales and cost the stock materials through menu-item
  mappings. Restore stock when a physical count recorded zero on hand. Use
  the day an order reaches full payment when removing unpaid packaging closes it.
- [x] Apply all 62 migrations on the isolated test database. Pass 188 API
  checks across nine relevant suites, 93 focused POS checks, 32 contract
  checks, workspace typechecks, and `git diff --check`. The final corrected
  full POS suite passes 270/270 checks.
- [x] Deployed and verified in Phase 3 below as part of
  `cafe-20261119-7d01337`; all eight legacy packaging assignments were restored.

## Completed delivery — retire separate packaging-fee reporting (18 November 2026)

- [x] Update approved scope and API contracts: takeaway packaging remains a
  product cost; separate fee revenue, recovery, and pricing targets are retired.
- [x] Remove the separate packaging-economics report, fee attribution, and
  pricing targets. This release also removed order assignment, which the
  corrective delivery above restores.
- [x] Add a migration that archives existing `PACKING` sale products, drops
  assignment storage, and prevents those products from being reactivated. Keep
  historical orders and price-history records unchanged.
- [x] Remove fee attribution from gross-profit, sales-analytics, and pricing
  experiment calculations and contracts. Retain packaging material costs in
  product COGS.
- API (30 files / 270 tests), POS (35 files / 259 tests), and contracts
  (10 files / 32 tests) suites pass. API, POS, and contracts typechecks and
  production builds pass.
- Production release `cafe-20261118-f66d791` applied
  `20261118150000_personnel_profiles` and
  `20261118160000_retire_packaging_fee_sales`; all 61 migrations are current.
  The deployment evidence is in
  [`production-gates.md`](planning/production-gates.md).

## Completed backend follow-up — late recipe costing for paid orders (18 November 2026)

- [x] When a post-activation paid order remains pending because an item has no
  complete costing snapshot, saving that product's costing resolves only the
  incomplete item snapshots and retries the whole order.
- [x] Prevent partial deduction while any item is unresolved or required stock
  is short; preserve completed snapshots and leave pre-activation orders alone.
- [x] Inventory integration tests pass 40/40; activation tests pass 10/10;
  API typecheck and `git diff --check` pass. GPT-6.1-sol review found no
  actionable issues.
- Left: none for this backend follow-up.

## Active delivery — required deferred-order customer name (18 November 2026)

- [x] Require a customer name before moving an order to the unpaid list.
- [x] Remember up to 100 previously used names in the POS browser and offer
  them as input suggestions; save a name only after the order moves successfully.
- The final POS suite passes 259/259. Left: review the required-name form and
  suggestions in an authenticated POS browser.

## Active delivery — POS deferred-order count (18 November 2026)

- [x] Add a live count of open orders moved to the deferred “تسویه‌نشده” list
  beside the dine-in/takeaway selector, with a shortcut to that list.
- [x] Refresh the count with POS operational refreshes and after order actions;
  count every page returned by the existing deferred-order listing.
- The final POS suite passes 259/259. Left: review the changed POS UI in an
  authenticated browser.

## Active delivery — Personnel profiles and staff-order entry (18 November 2026)

- [x] Add name-only personnel profiles in «حساب پرسنل» and let the cashier
  choose a profile before opening an order.
- [x] Reuse the takeaway order builder for personnel orders, showing the
  selected person in the order context and preserving the signed-in user as the
  creator/audit actor.
- [x] Persist the selected name with staff-consumption entries and retain the
  existing staff-benefit, discount, and inventory-recognition behavior.
- [x] Add the profile migration and apply it to the local development database.
  The profile migration is also applied in production. Prisma generation,
  contracts/API/POS typechecks, and the final full API/POS/contracts suites pass.
- Left: authenticated POS browser acceptance of profile creation, selection,
  personnel order entry, and the returned account history.

## Active delivery — POS ticket time, order editor, and stock alerts (18 November 2026)

- [x] Include the server-recorded Tehran print time in the centered header row
  of the bar ticket, between the dine-in/takeaway label and order number.
- [x] Increase contrast for saved order items and enlarge the quantity controls
  in the opened order editor.
- [x] Add an inventory alert count and detail panel in order-taking for roles
  that already have inventory access; include low, empty, and untracked items.
- [x] The local dine-in flow opened an active order and expanded one saved item.
  The local development database needed its pending additive packaging migration;
  it was applied. Contracts, API, and POS typechecks plus the final full suites
  pass; the VPN/TUN route issue was resolved by the local Compose subnet change.
- Left: recheck the updated editor and alert panel in an authenticated browser.

## Completed local operations fix — VPN TUN / Docker subnet collision (18 November 2026)

- [x] Diagnose local POS sign-in failure: POS-to-API proxy responds, but API
  readiness reports the database unavailable. Docker publishes PostgreSQL from
  `172.18.0.2:5432`; v2rayN's sing-box TUN also uses `172.18.0.1/30`, and
  `ip route get 172.18.0.2` selects `singbox_tun` instead of Docker's bridge.
- [x] Configure the local Compose default network as `172.30.50.0/24`, away
  from the tunnel subnet and LAN. The API still reaches PostgreSQL through the
  existing host port `127.0.0.1:5433`; the named database volume is unchanged.
- [x] Apply the Compose network change to the local PostgreSQL container. The
  live bridge now uses `172.30.50.0/24`; the API continues to connect through
  `127.0.0.1:5433`, using the existing named volume.
- [x] Verify API and POS-prefixed readiness report `database: connected`, and
  refresh the local POS to its authenticated table workspace.
- [x] Keep v2rayN at `172.18.0.1/30`; public HTTPS succeeds and
  `ip route get 1.1.1.1` selects `singbox_tun`.
- No application/authentication code, database data, or production service changed.

## Historical delivery — POS packaging product assignments (restored 19 November 2026)

The order-time chooser and assignment persistence described below are restored
by the active correction at the top of this checklist. Separate recovery
reporting, fee attribution, and price-experiment targets remain retired.

- Browser feedback refinement: removed the packaging type/price/quantity section;
  new assignments default to all editable current product units. Existing assignments
  retain saved choices. Enlarged the item area and applied Impeccable typeset/layout
  refinements. POS typecheck, layout/type scans, and diff check pass; browser
  confirmed all three draft products selected.
- Follow-up browser feedback: refined the quantity stepper and back button layout,
  removed the footer selection summary and per-row “تعداد سفارش” text. Browser
  confirms all three rows remain selected and both requested text elements are absent.
- Hid the browser-native number input steppers to avoid duplicate quantity controls;
  the local POS view now shows only the custom −/+ buttons.
- Removed PACKING products from category grids and their visible item counts; added
  a horizontally centered toolbar button that opens the selected category’s packaging
  assignment workspace. Browser confirms the button is visible and PACKING is absent
  from the displayed product cards.
- GPT-6.1-sol reviewed the latest UI follow-up; no actionable findings. No backend
  files changed in this follow-up.
- Removed the “اختصاص کالاها به بسته‌بندی” action from draft and saved packing
  lines in the order summary; authenticated POS accessibility tree confirms it is absent.

- [x] Add the center-panel packaging workspace without changing the surrounding
  order summary/category navigation layout.
- [x] Persist packaging-to-order-item links and assigned quantities through
  order creation, supported edits, order reads, and inventory recognition.
- [x] Use recognized assignments in gross-profit packaging revenue attribution
  and show assigned packaging product names and quantities in the per-product
  breakdown. The focused API packaging tests (5/5), report UI test, API/POS/
  contracts typechecks, and `git diff --check` pass.
- [x] Preserve existing PACKING catalog prices, product identity, and stock
  costing behavior.
- [x] Contracts, API, and POS typechecks pass; `git diff --check` passes. No
  tests or database migrations were run.
- [x] Sol 6.1 reviewed the UI and backend changes; no actionable findings
  remain. The review considered the 1024×576 layout, but did not perform
  browser visual acceptance.
- Superseded: the assignment workspace and saved assignments were removed.

## Active fix — Base recipes and product accompaniments (18 November 2026)

- [x] Give an optional menu group with no selected option its own base recipe,
  separate from recipes configured for actual options.
- [x] Add optional product-level served-alongside stock items/reusable recipes;
  apply them to all options, previews, saved costing snapshots, and channels.
- [x] Keep served-alongside rows out of reusable recipe components so choosing
  an existing recipe inherits only its main ingredients.
- [x] Add focused UI/API/contracts coverage. API packaging tests pass 25/25;
  POS inventory workspace tests pass 44/44; contracts pass 32/32. API, POS,
  and contracts typechecks pass; the isolated `cafe_management_test` reset
  applied the additive served-alongside migration. The local development
  database has 58 migrations and none pending.
- An earlier integrated POS run passed 239/260 tests. After follow-up fixes,
  the final full POS suite passes 259/259. The final API and contracts suites
  also pass.
- [x] GPT-6.1-sol reviewed the final implementation and regression tests; no
  actionable findings remain.
- Left: browser visual acceptance is not verified because the open POS tab
  shows the sign-in screen.

## Completed delivery — Inventory management onboarding (18 November 2026)

- [x] Visit all six management tabs in the attached local POS: purchases,
  stock items, product recipes/costs, shared recipes, physical counts, and
  stock movement history. Keep analysis/report views outside this change.
- [x] Add short, optional, keyboard-accessible Persian workflow guides and
  navigation to prerequisites through the existing unsaved-draft guard.
- [x] Distinguish first use, empty filtered results, and failed prerequisite
  reads. Add stock-form focus, prerequisite navigation, and filter recovery.
- [x] Explain purchase row totals, recipe batch output, count prefilled values,
  and draft versus posted stock effects. Clarify shared-recipe field layout.
- [x] Verify all six guides at 1280×900 and 390×844 without document overflow;
  exercise purchase no-result recovery and count first use in the local browser.
- [x] POS typecheck, 39 inventory workspace tests, and `git diff --check` pass.
  An additional reference/chart run passed 4 tests and failed 1 existing chart
  assertion expecting `سود محاسبه نشده` while the current chart renders
  `سود ناخالص محاسبه نشده`; that analysis-only mismatch remains outside scope.
- Left: physical café-device and operator acceptance. No business data,
  backend, production service, commit, or deployment changed in this stage.

## Active fix — Pricing experiment usability and chart rendering (17 November 2026)

- [x] Fix chart sizing, guard experiment and scenario drafts on inventory
  navigation, accept Persian and Arabic numerals in prices and dates, and show
  category and catalog price in explicit product choices.
- [x] Split Developer inventory navigation into management and analysis groups;
  add searchable, contextual product choices, recoverable row-validated form
  drafts, Persian numeral support, focused errors, validated/debounced custom
  comparison requests, and concise readiness guidance for inconclusive reports.
- [x] POS typecheck and `git diff --check` pass.
- An earlier focused POS run passed 63 and failed 5 before selector and
  navigation assertions were updated. The final full POS suite passes 259/259.
- Left: manually verify draft recovery, chart geometry, and narrowed layouts in
  the local browser.

## Completed delivery — Inventory overview trend filters (17 November 2026)

- [x] Keep the combined net-sales, cost-of-goods, and gross-profit chart and
  remove the duplicate standalone gross-profit chart.
- [x] Add accessible per-series filters, keeping at least one series visible,
  while retaining the cost-coverage summary and existing date controls.
- [x] POS typecheck and `git diff --check` pass. Automated tests were not run.

## Completed delivery — Developer Manager parity and exclusive analysis views (16 November 2026)

- [x] Record the updated scope: Developer receives all Manager capabilities;
  Manager is excluded from inventory overview, sales-channel, peak/contribution,
  gross-profit, and pricing-experiment views.
- [x] Update server authorization and POS navigation/workspaces for role parity.
- [x] Keep all five exclusive views absent from Manager navigation and clamp
  restored Manager view state; deny Manager access to the dedicated analysis
  report and pricing-experiment API routes.
- [x] Add or update regression coverage for Developer Manager-only workflows,
  Manager denial of the five views, and Staff restrictions.
- [x] Build and verify the changed API and POS artifacts.
- [x] Commit and push each changed file separately, then upload and activate a
  coordinated VPS release under the production gates.
- Left: physical café-device acceptance remains a separate operational gate.
  The deployed release is `cafe-20261116-33362ad`; see the release evidence in
  [`production-gates.md`](planning/production-gates.md).

## Completed delivery — Inventory finance Phases 2–3 correctness and coverage (15 November 2026)

- [x] Reviewed Stages 17–19 implementation, contracts, migrations, and tests against the approved plans and ADR 0013. Findings and coverage assessment: [inventory finance review](reviews/inventory-finance-review-2026-11-15.md).
- [x] Re-ran the full isolated API suite, 29 files / 254 tests, POS suite, 35 files / 244 tests, and contracts suite, 8 files / 28 tests. All passed. API reset applied all 53 migrations to `cafe_management_test`; API, POS, and contracts typechecks passed.
- [x] Reproduced calculation and history-matching defects with controlled service-level fixtures. Existing passing tests do not establish complete financial correctness. No implementation fixes or persistent regression tests were added during the review.
- [x] Fixed all eight review findings. Added actual PostgreSQL/API regressions for historical option/weight units, category-specific packaging cohorts, normalized variants, overlapping-target contribution break-even, incomplete costs, and scoped/effective price history.
- [x] Reconciled operational and financial packaging revenue. Added order-entry timestamp lifecycle, fully costed/mixed-cost reports, independent peak/AOV/decomposition expectations, and successful dashboard/error-retry/CSV tests. Fixed invalid money labels found during the live browser check.
- [x] Exercised the local Manager workflow at 390×844 and 1280×800, with real API responses, half-hour analytics, incomplete-data disclosures, multi-category packaging selection, volume simulation, and CSV download. Wide tables scroll within the panels; no page overflow or browser warnings/errors were observed. Created one clearly labeled local analytical QA experiment; catalog prices were unchanged.
- [x] Full post-fix verification passed: API 30 files / 267 tests, POS 35 files / 250 tests, contracts 8 files / 28 tests, all affected typechecks and production builds. Final focused API regressions pass 11 tests; affected component tests pass 9 tests. All ten original controlled review examples now return their expected results. [Completion evidence](reviews/inventory-finance-completion-2026-11-15.md).
- Left: no Phase 1–3 implementation or local verification items remain. Production release `cafe-20261115-aadc136` is complete; see the deployment evidence below. Physical café-device acceptance remains a separate release gate. The sold-products regression coverage follow-up remains open.

## Active fix — Sold-products historical undercount (15 November 2026)

- [x] Traced report dates, product identity, and inventory recognition dependency; verified production aggregates in read-only transactions.
- [x] For Tehran 2026-10-17 through 2026-11-15, پنینی بیکن گوشت has 20 paid, non-deleted, non-staff units, also confirmed by last active settlement date. Historical names: بیکن گوشت گرم 11, پنینی بیکن گوشت 9. Same product ID; only 2 units appear in eligible consumption records. Production recognition history starts 2026-11-12.
- [x] Sold-products API now derives quantity and realized revenue from fully paid order items by final active settlement date, independent of inventory consumption records. It displays the current product name by stable product ID. Cost and stock-turnover reports still use their historical snapshots.
- Left: Add regression coverage for missing recognition records, renamed products, reversed settlements, and Tehran date boundaries. The implementation is included in production release `cafe-20261115-aadc136`; the follow-up coverage remains open.

## Completed delivery — Phase 1 packaging economics and price history (16 November 2026)

- [x] Preserve canonical gross profit while separating packaging revenue,
  attributable material cost, recovery, and completeness.
- [x] Classify packaging materials in nested recipes for future cost snapshots;
  expose historical cost components with ambiguous identity as unclassified.
- [x] Add Manager packaging economics with product, selected-option, and
  channel views, category summaries, Tehran-date trends, exact charge allocation,
  and clear limits.
- [x] Capture the current effective catalog as a baseline without inventing
  prior price changes. Atomically record later product, option, override,
  discount, and packaging-charge changes.
- [x] Add a bounded Manager price-history API and cover date/product/option/
  packaging filters, shared options, no-op writes, concurrency, and access.
- [x] Review test completion and add edge coverage for legacy/unvalued costs,
  duplicate product lines, option variants, largest-remainder rounding, zero
  packaging cost, Tehran date boundaries, invalid cursors, reversals, and
  Manager authorization; run affected suites and typechecks.
- [x] Set every active category-specific packaging charge to 20,000 Toman in
  production, record the migration as its own price-history source, and preserve
  historical order snapshots.

Verification: `pnpm --filter @cafe/api test` passed with the new migration
applied to the isolated `cafe_management_test` database. The updated admin and
inventory integration files pass 58 tests; the full POS suite passes 240 tests
across 32 files; contracts pass 18 tests across 4 files; API, POS, and contracts
typechecks pass. `pnpm --filter @cafe/api test:migrations` verifies 51 migrations,
including existing-data upgrade, exact seed, atomic failure, and clean backup
restore. `git diff --check` passes.

Production release `cafe-20261115-aadc136` applied the migration and verified
366 catalog price-history baseline rows before any later price change. Inventory
movement/count reconciliation remains unavailable because those records do not
preserve component roles; the report states this explicitly.

Left: no Phase 1 implementation, verification, or authorized catalog price
change remains. Physical café-device and live screen-reader acceptance remain
separate.

## Completed delivery — Phase 2 sales, contribution and peak-hour analytics (15 November 2026)

- [x] Add bounded Manager analytics APIs with separate operational-demand and
  financial-recognition time bases, Tehran heatmaps, interval comparisons, and
  product/category/option/channel/day filters.
- [x] Add first-entry timestamps for new order-item lines; preserve null on
  historical rows and use order creation time as a labeled fallback.
- [x] Reuse eligible-order, recognized-consumption, costing-coverage, and
  packaging-attribution rules for overview, contribution, and product peaks.
- [x] Add the Persian RTL Manager dashboard with overview, peak-hour, product
  comparison, and product-detail sections.
- [x] Add API, contract, and responsive component coverage for the Phase 2
  acceptance cases; run the affected suites, typechecks, and builds.

Verification: `pnpm --filter @cafe/api test` passed after its reset applied the
item-entry migration to isolated `cafe_management_test`; the focused analytics
integration file passed both tests. The POS suite passed 33 files / 242 tests,
and contracts passed 6 files / 22 tests. Contracts, API, and POS typechecks;
API and POS production builds; and `git diff --check` passed. POS browser/device
acceptance had not yet run at the implementation checkpoint. The later
coordinated production migration and deployment are recorded below.

Left: no Phase 2 implementation items remain. Phase 1's populated-catalog
baseline and release checks remain open independently. Phase 3 code work can
begin; live pricing experiments should wait until that Phase 1 release gate is
closed.

Schedule update (15 November 2026): Manager analytics now records the daily
08:00–00:00 opening window, marks buckets from 00:00 up to (but not including)
08:00 as scheduled closures,
and calculates contribution per operating hour using 16 scheduled hours per
day. Sales recorded outside opening hours remain included and are labeled.
Verification: focused API integration, POS component, and contract checks plus
the affected typechecks and API/POS production builds passed. Production
deployment is recorded below.

## Completed delivery — Phase 3 pricing experiments and strategy evaluation (15 November 2026)

- [x] Add Manager-only experiment records and targets, automatically associate
  matching Phase 1 price events, and surface incomplete/mismatched history.
- [x] Add equal full-day pre/post reports using historical snapshots and the
  existing settlement, contribution, cost-coverage, and packaging rules.
- [x] Add daily trends, affected/unaffected product and option impact,
  packaging recovery, reconciled price/volume/mix/cost decomposition, and
  contribution-based volume break-even analysis.
- [x] Add fixed-cost coverage using 265,000,000 Toman per month and non-mutating
  price/volume scenario simulation.
- [x] Add the Persian RTL Manager dashboard and CSV export.
- [x] Add API, contract, and component coverage; run affected tests, typechecks,
  builds, and whitespace checks. No production data change or deployment.

Verification: the full isolated API suite, including pricing integration and
Shapley methodology coverage, passes. Contracts pass 28 tests across 8 files;
the full POS suite passes 244 tests across 35 files. Contracts, API and POS
typechecks and builds pass, as does `git diff --check`. The isolated test
database migration reset and 53-migration rehearsal pass. The local development
database has all 53 migrations applied, including the Phase 1, Phase 2, and
Phase 3 migrations. Production deployment is recorded below. Browser/device
acceptance was not run at this implementation checkpoint.

Left: no Phase 3 implementation or verification items remain. The Phase 1
catalog baseline is deployed and recorded; physical café-device acceptance
remains open.

## Completed delivery — Phase 1–3 POS finance UI critique and refinements (16 November 2026)

- [x] Ran the Impeccable dual-agent critique on the Phase 1–3 inventory
  workspace. Heuristic score: 29/40 (Good); deterministic design scan reported
  no issues across the five targeted TSX surfaces.
- [x] Reduced analytics filter and KPI density, grouped Developer inventory
  navigation into seven management and four analysis sections, consolidated
  time-basis guidance, and removed lettered report headings.
- [x] Confirmed the role-aware POS drawer already groups Staff and Manager
  destinations by work area; added a named navigation landmark and a visible
  seven-section management heading to the Manager inventory navigation.
- [x] Made pricing trend gaps retain one series color and explain missing days;
  added Persian-calendar dates, larger scroll-contained chart labels, and
  expandable daily data tables. Raised related controls to 44px. Set the chart
  scroller to show its value axis at the initial phone-width position and
  exposed keyboard focus and the missing-data note to assistive technology.
- [x] Signed in to the local Developer POS in the browser and reviewed the
  Phase 1 packaging economics, Phase 2 analytics, and Phase 3 pricing report.
  A stale browser tab initially lost its local services; after restarting
  those services, all three report views loaded with the local seeded data.
- [x] At a 360px browser viewport, the chart area scrolls within its card and
  the page itself has no horizontal overflow. Keyboard arrows move the chart;
  Enter opens the daily table, and the browser accessibility tree exposes the
  chart descriptions, table headings, and missing-day explanations.
- [x] POS typecheck and `git diff --check` pass. Automated tests were not run.
  The local `hosein` Developer login is stored in the git-ignored
  `.env.developer.local` file (mode 0600).

Left: standalone screen-reader output was not checked. The browser console
showed one intermediate `useId` import error during hot reload; the import was
fixed, the report rendered, and no newer console error appeared. No production
data or deployment was changed.

## Production release — Inventory finance Phases 1–3 (15 November 2026)

- Released `main` commit `aadc1364f4bf3e03caf05d5ffe0d0336659d1a11` as
  `cafe-20261115-aadc136` after committing and pushing each changed file
  separately. The release artifact SHA-256 is
  `f127536f21e77f40f23ea4009d2a8ed7d8b19ba8bb94bbe73cbc2efa35c91b10`.
- Applied migrations `20261115120000_packaging_economics_price_history`,
  `20261115150000_sales_analytics_item_entry`, and
  `20261115170000_pricing_experiments` after confirming they were the only
  pending migrations and validating the pre-release database backup.
- Production Prisma status reports all 53 migrations current. The baseline
  created 366 `BASELINE` price-history rows; no pricing experiments existed
  immediately after migration.
- API liveness/readiness, direct public-menu API, web menu proxy/page, POS page,
  and public `/pos/release` return expected responses. Manager analytics and
  pricing routes are present and require authentication (401 unauthenticated).
  API, POS, and web services are active with zero automatic restarts.
- VPS product-image storage remains at 32 files / 5,759,237 bytes. Environment
  files, developer image uploads, POS development/cache output, and unchanged
  POS public assets were excluded from the transfer.
- Verified pre-release database backup:
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261115-aadc136.dump`
  (SHA-256 `99132b6b9d6a8adcca6971ca399b96b1d58bdbbdf81696c977899cbc594a0e52`).
  Verified rollback archive:
  `/opt/cafe-menu-release-backups/rollback-before-cafe-20261115-aadc136.tar.gz`
  (SHA-256 `721d0cdf5a298fb31bdc7799ebcaa5e0f08f3d3f59c6975c5eeb1e8bd2e3f249`).
- Left: physical café-device acceptance remains a release gate.

## Production release — POS finance refinements and packaging price (16 November 2026)

- Released `main` commit `89975fc81f39c171697e2b8e67c5ad07c67bd0f3` as
  `cafe-20261116-89975fc`; each changed file was committed and pushed
  separately. The coordinated API, contracts, POS, and web artifact SHA-256 is
  `93ad618c1ad5ffe86bb1f3c4b5cd1957639b2b637476a2bbda405d1c75afe154`.
- Applied `20261116160000_catalog_price_migration_source` and
  `20261116170000_packaging_charge_20000` after confirming they were the only
  pending migrations and validating the pre-release backup. Production reports
  all 56 migrations current.
- All 16 active category-specific `PACKING` products now cost 20,000 Toman.
  The migration recorded 16 `CATALOG_PRICE_MIGRATION` history events and 16
  matching audit entries; it did not alter historical order snapshots. New
  source categories and the menu seeder now use the same 20,000 Toman default.
- API liveness/readiness, direct public-menu API, web public-menu proxy/page,
  POS page, and public `/pos/release` return HTTP 200. The unavailable-menu
  fallback is absent. `/pos/release` reports `cafe-20261116-89975fc` with
  `Cache-Control: no-store, max-age=0`. API, POS, and web services are active
  with zero automatic restarts.
- The PostgreSQL 17.11 pre-release backup passed `pg_restore --list` with 420
  entries: `/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261116-89975fc.dump`
  (SHA-256 `2e1e7ced40ea438cc334a8aea1ea50690ad15b16b4701ad577dd57f81a60b686`).
  The verified rollback archive is
  `/opt/cafe-menu-release-backups/rollback-before-cafe-20261116-89975fc.tar.gz`
  (SHA-256 `81e722bdc60f3af5de41d2f91447000702a18319a28242253b23345beeb511da`).
- VPS product-image storage remains at 32 files / 5,759,237 bytes. No
  environment file or product-image data was transferred. Next.js development,
  cache, standalone, types, turbopack output, and source maps were excluded.
- Local API tests and contracts tests pass; API, contracts, POS, and web
  typechecks and API/POS/web production builds pass. A test-database migration
  rehearsal verified no-discount, fixed-discount, and percentage-discount
  packaging price history and audit records. Live POS interaction and
  screen-reader acceptance were not run.

## Active delivery — Privacy-safe public-menu traffic analytics (13 November 2026)

- [x] Add structured Nginx access logging with `/t/:token` redaction and
  request-ID QR correlation.
- [x] Add a daily aggregator that preserves daily/monthly request, QR,
  peak-hour, payload-byte, and approximate unique-IP metrics without retaining
  raw IPs or request-level identifiers in summaries.
- [x] Add an operator report command and document metric definitions and
  limits.
- [x] Back up and activate only the required Nginx, script, and systemd changes
  on the VPS; the public app, database, and uploaded product images were not
  changed.
- [x] Validate Nginx syntax, aggregate retained logs, and generate daily and
  monthly reports. `/menu` totals include QR landings once; redirect counts
  remain separate.
- [x] Extend reports with the highest daily payload, exact HTTP status-code
  counts, and menu-image traffic separate from other services; include
  `/_next/image` and uploaded-image routes.
- [x] Document CDN-side metrics and the image-only cache boundary without
  activating a CDN.

Verification: `nginx -t` passed after activation. The aggregator processed
1,272,728 access-log records into 15 Tehran-date summaries; 858 malformed lines
were skipped. The November 1–13 report shows 4,109 `/menu` requests, 391 legacy
QR-route requests without correlation IDs, an approximate 1,375 distinct IPs,
and 16.08 GB of response-body payload (15.56 GB menu service, including 14.88
GB menu images; 520.00 MB other services). The highest daily payload was 1.92
GB on November 11 (1.87 GB menu service; 43.73 MB other services). Exact HTTP
status counts are reported for all routes, menu service and other services.
Image recognition includes `/_next/image` and `/api/product-images/`. The
report labels body-byte limits; these are not delivered network-traffic totals.
Nginx, API, web, POS, and the analytics timer are active; the analytics service
completed successfully without a restart.

Left: observe a real `/t/:token` scan and its `/menu` landing after activation;
the legacy QR requests cannot be paired retrospectively. CDN Cache Hit Ratio,
client-delivered bytes and origin bytes require a provider and remain deferred
until CDN activation. The runbook documents the image-only public cache
allowlist and bypass rules for other API and POS content. The daily timer runs
at 00:30 `Asia/Tehran`.

## Completed delivery — Sold products table in inventory report (13 November 2026)

- [x] Extend the Manager gross-profit response with sold item counts and saved
  weight totals by product and channel.
- [x] Add a one-row-per-product sales table with current menu price, quantity,
  dine-in sales, takeaway sales, unknown-channel sales and total net sales.
- [x] Support sorting by current price, quantity, dine-in revenue, takeaway
  revenue and total revenue; reuse the report's Persian date-range filter.
- [x] Preserve full-payment and saved-channel semantics, retain legacy
  unclassified sales, and keep the PACKING service in café totals without
  listing it as a menu product.
- [x] Cover fixed and weighted quantities, channel reconciliation, sorting,
  unknown channels, PACKING exclusion, missing current prices and date changes.
- [x] Complete the independent Sol 6.1 medium implementation and test review;
  apply its coverage and copy corrections.

Verification: the inventory API integration file passes 30 tests; focused POS
dashboard/workspace tests pass 49 tests; contracts pass 18 tests. API and POS
typechecks, the API production build, contracts build and `git diff --check`
pass. The full POS suite passes all 237 tests across 32 files. One
ManagerWorkspace settlement-sheet test failed to find its payment row on the
first full run, then passed in its focused run, whole-file run and the clean
full-suite rerun. Browser/device acceptance was not run.

Left: browser/device acceptance remains unverified.

## VPS release — cafe-20261115-e0732f6 (15 November 2026)

- [x] Push all 16 pending `main` commits to `origin/main` before release; the
  release source is commit `e0732f6a8f18ea21b0fde61e26a27a962249a362`.
- [x] Build one compatible API/contracts/POS artifact for the sold-products
  inventory report update. Exclude environment files, uploaded product images,
  and POS development/cache/standalone output.
- [x] Validate the PostgreSQL 17 pre-release backup and previous coordinated
  API/contracts/POS runtime rollback archive.
- [x] Activate API, contracts and POS together. No schema migration was needed;
  production remains current at 50 migrations. Web, Nginx and the already-active
  menu analytics service were unchanged.

Artifact SHA-256:
`82ac5d895339610f2c4c349fefc22a77b9f2e99c56e20895181968bd32580c52`.
PostgreSQL 17.11 backup:
`/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261115-e0732f6.dump`
(SHA-256 `e596542c0379e4e64b3a0e0f6ee44c6f34b782baa61e10ad3dd4564db484ee0b`).
Runtime rollback archive:
`/opt/cafe-menu-release-backups/rollback-before-cafe-20261115-e0732f6.tar.gz`
(SHA-256 `92862ba553e4ca3cb19d0d45d3eba3f2a380e7b6918e0f10bcae6edb164d9b04`).

Verification: contracts, API and POS production builds pass. Local and public
`/pos/release` return HTTP 200 with release ID `cafe-20261115-e0732f6` and
`no-store`; public `/pos` and `/menu` return HTTP 200. The gross-profit API
returns HTTP 401 without Manager credentials. API readiness passes, all 50
migrations are current, API/POS/web/Nginx and the analytics timer are active
with zero systemd restarts, and product-image storage remains 32 files /
5,759,237 bytes. No product image or environment file was transferred.

Left: browser/device acceptance remains unverified.

## Completed delivery — Sales-weighted cost coverage dashboard (12 November 2026)

- [x] Extend the gross-profit report and contracts with revenue-weighted complete
  and incomplete cost amounts, café/channel/product coverage, and exact
  two-decimal percentage rounding.
- [x] Add Manager dashboard coverage indicators, channel summaries, a ranked
  incomplete-revenue list, and a safe link to current costing for active products.
- [x] Cover historical cost snapshots, mixed product/channel buckets, order and
  item discounts, two-part settlements, discount-allocation remainders, zero
  costs, empty periods/channels, PACKING rows, reversals, deletions and staff
  consumption.
- [x] Complete the Sol 6.1 high review and close its implementation and test
  findings.

Verification: the final API inventory integration file passes 29 tests. The
complete POS suite passes 233 tests across 32 files; the focused dashboard and
workspace suites pass 45 tests. The full API suite passes from a fresh isolated
test reset with all 50 migrations applied. Contracts build and tests pass (18
tests). API and POS typechecks and `git diff --check` pass. No browser viewport
check was run; the UI behavior is covered by component tests.

The weighted bucket fixture reconciles 240,000 Toman total sales into 190,000
with complete cost and 50,000 incomplete. It verifies the same product's TABLE
bucket at 50% coverage, its separate complete TAKEAWAY bucket, and exact
multi-settlement revenue. Historical sales remain tied to their saved cost
snapshots; current recipe edits do not backfill them.

Left: none for this delivery. Browser viewport acceptance remains unverified.

## Active delivery — Takeaway vs. dine-in sales analytics test coverage (12 November 2026)

- [x] Add Manager report integration coverage for channel/origin classification,
  structured packaging identity, final payment timing, Tehran boundaries,
  discounts, empty groups, exclusions, removed packaging, same-table orders,
  deferred orders, reversals followed by repayment, and both legacy-origin paths.
- [x] Add POS coverage for report rendering, Persian custom dates, date presets,
  empty/error states, historical-origin disclosure and inventory navigation.
- [x] Run the API regressions, full POS suite, contracts suite, typechecks and
  whitespace check.
- [x] Complete the final independent Sol 6.1 review; no material coverage gaps
  remain for the supported order model.

Verification: the four-file API regression batch passed 111 checks; after two
additional API scenarios were added, the final sales-channel file passed all 10
tests. The complete POS suite passes 229 checks across 32 files; the focused POS
report/navigation files pass 36 checks. Contracts pass 18 tests. API, POS, and
contracts typechecks and `git diff --check` pass. The report tests cover active
replacement payments and ordinary historical channel fallback. Preset tests
exercise a UTC/Tehran date boundary, distinct reconciled reports, progress values
and AOV bar widths.

Scope boundary: the current order model supports whole-settlement reversals, but
not partial refunds, cancelled-order records, or an explicit test-order flag.
Coverage verifies full reversal and deletion exclusions. Partial-refund revenue
and test-order exclusions cannot be asserted until those records exist. Deferred
legacy orders without a saved original channel are surfaced separately and
excluded from the classified totals.

Left: none for this test-coverage delivery. Partial refunds, cancelled-order
records and explicit test-order flags remain outside the current order model.

## VPS release — cafe-20261112-12705d6 (12 November 2026)

- [x] Push remembered commit `2d4fc64` and release commit `12705d6` to `origin/main`.
- [x] Build and checksum the API/contracts/POS artifact; exclude environment files,
  uploaded product images and POS development/cache output.
- [x] Create and validate a PostgreSQL 17 pre-release backup and the previous
  API/contracts/POS runtime rollback archive.
- [x] Apply the five reviewed additive migrations; production is current at 50.
- [x] Activate API, contracts and POS. Keep the web service and uploaded image
  storage unchanged.

Artifact SHA-256: `816a4c8e6f578f9176431edc82afc483a48b1a41d074c412240dd7f845440f81`.
The PG17 database dump is
`/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261112-12705d6.dump` (SHA-256
`58f36ad801bcf819efb01c383b5ea9cc8aaa10d0d11927e8f75acbad91cf6281`); the
rollback archive is `/opt/cafe-menu-release-backups/rollback-before-cafe-20261112-12705d6.tar.gz`
(SHA-256 `3c543ea64f2483140512babe8e90b9b483f92ed80ffd73617bbb4f4ae811a1b5`).

Verification: Prisma reports all 50 migrations current. API readiness, the
internal public-menu API, public-menu proxy, `/menu`, `/pos` and `/pos/release`
return HTTP 200. The Manager sales-channel report returns 401 without
credentials. `/pos/release` returns `cafe-20261112-12705d6` with `no-store`.
API, POS and web services are active with zero restarts after release. Product
image storage remains 32 files / 5,759,237 bytes; no image data was transferred.

Left: none for this release. Browser acceptance remains unclaimed as recorded in
the implementation stages above.

## Local implementation complete — Conditional packaging and nested takeaway recipes (12 November 2026)

- [x] Inspect existing multiple-packaging and nested-recipe capabilities and record approved scope.
- [x] Add quantity conditions, grouped order allocation and takeaway recipe overrides.
- [x] Add reusable preparation editor and normal/takeaway ingredient editing.
- [x] Verify exact latte/cookie example, split rows, edits, snapshots and lifecycle regressions.

Delivered per-unit, complete-group and once-per-product packaging, optional
inclusive quantity bands, and deterministic allocation across split rows/options
of the same product. Added a Manager reusable preparation editor and complete
normal/takeaway ingredient recipes, including nested cookie/wrapper recipes.
Absent overrides inherit normal recipes. Existing packaging defaults and omitted
configuration fields remain compatible. Partial recipe-save retries retain the
latest saved recipe versions. Inactive stock nested inside preparations is
reported as incomplete rather than costed as an active ingredient.

Verification on Node 24.21.0:
- 133 API integration checks pass: packaging 19, inventory 24, activation 9,
  orders 60, admin/Manager 21. The eight new packaging scenarios verify quantities
  1 through 5, cups/caps/cookies/wrappers/whole holders, split rows, quantity edits,
  preserved snapshots, per-order quantity bands, option overrides/inheritance,
  grouped shortages/receipt retries/restoration, separate product groups,
  inactive nested stock, invalid conditions/references and cycle/role checks.
- Complete POS suite: 223 checks pass across 31 files. Six new UI scenarios cover
  reusable nested preparation creation without a menu product, separate takeaway
  ingredient selection/save/load/clear, group/range rules, invalid ranges before
  writes, and version-correct retry after a partially saved recipe sequence.
- Contracts: 18 checks pass. API/POS typechecks and builds pass. Whitespace
  diff check passes. The first broad API run had a startup timeout under parallel
  build load; the complete affected regression files passed on a quieter rerun.
- Fresh isolated test reset applied all 50 migrations. The additive takeaway
  recipe override migration is also applied to local development, whose schema
  is current. Local API readiness and POS page return HTTP 200.
- Manager setup instructions and the quantity table are in
  `planning/inventory-costing.md`, under the latte/cookie example.

Left: live browser workflow/visual verification is blocked by `The browser access
host is unavailable`; automated UI acceptance is complete but live browser
acceptance is not claimed. This implementation was included in the coordinated
VPS release recorded below.

## Local implementation complete — Takeaway packaging (12 November 2026)

- [x] Record approved stock packaging mapping and channel-specific costing/report scope.
- [x] Implement contracts, additive migration, packaging mapping and snapshots.
- [x] Add Manager packaging editor, channel previews and profit comparison.
- [x] Verify costing, turnover, lifecycle, authorization, validation and UI regressions.

Delivered product-level `takeawayPackaging` stock mappings, channel-specific
previews and gross-profit rows, immutable resolved order requirements, and an
original inventory sale channel so setting a dine-in order aside does not add
packaging, including when new items are added later. Existing turnover cutoff,
full-payment recognition, pending retries and restoration rules cover packaging.
Empty mappings clear packaging; omitted mappings preserve it for older clients.

Verification on Node 24.21.0:
- 125 relevant API integration tests pass: packaging 11, inventory 24,
  activation 9, orders 60, Manager/admin 21. New scenarios cover recipe and
  purchased items, multiple fractional packaging quantities, weighted items,
  option recipes, Manager permissions, invalid/duplicate/inactive references,
  stale edits, save/clear behavior, historical snapshots, partial/full payments,
  split channel margins and aggregate totals, missing valuation, disabled
  turnover and shortages, receipt retries, reversals, repayment, deletion and
  deferred dine-in item additions.
- Full POS suite: 217 tests pass across 31 files. Four new UI checks exercise
  packaging load/edit/save/remove, channel preview invalidation, duplicate-row
  rejection, and separate gross-margin rows for the same product.
- Contracts: 18 tests pass. API/POS typechecks and builds pass; diff whitespace
  checks pass. Generated Prisma client matches the additive schema.
- Fresh isolated test DB reset applied all 49 migrations. The two new additive
  migrations were also applied to local development; schema status is current.
  Local API readiness and POS page return HTTP 200.

Left: live browser workflow/visual verification could not run because the CUA
provider returned `The browser access host is unavailable`. Automated UI checks
are complete; browser acceptance is not claimed. This implementation was included
in the coordinated VPS release recorded below.

## Completed delivery — Screenshot-led inventory implementation (11 November 2026)

- [x] Owner selected Image 4 overview, Image 1 stock inspector, Image 2 profit
  report. Implement the scoped charcoal/amber inventory world with Estedad/RTL.
- [x] Add a searchable, paginated overview table and stock detail/movement pane;
  preserve purchase-first navigation and existing writes/confirmations.
- [x] Owner approved optional manually configured per-item base-unit warning
  thresholds. Add the nullable exact-decimal schema field, Manager API/editor,
  optimistic versioning, audit snapshots and exact alert comparison. No forecasts
  or automatic purchasing. The additive migration was applied in the coordinated
  VPS release recorded below.
- [x] Add daily paid-order revenue/COGS/profit to the existing Manager report;
  use Tehran recognition days, retain null costs/margins and signed losses.
  Show current-menu category contribution with explicit attribution.
- [x] Remove product images from every inventory-related panel as requested.
- [x] Verify 24 inventory + 9 activation API integration checks, migration
  fresh/upgrade/restore checks through all 47 migrations, and API/POS typechecks.
  The final full POS suite passes 213 tests with two workers; production build passes.
- [x] Capture desktop and phone overview/stock/profit plus mobile purchase,
  recipe/count and navigation open/closed states. Page-measured viewports are
  1713×918 and 390×844; actual provider JPEG sizes are separately recorded in
  `.impeccable/review/inventory-20261111/capture-manifest.json`. Native key/scroll
  no-op captures were discarded; final evidence uses locator-driven scrolling.

The one static design scan returned zero findings. Review corrections preserve
null costs, show isolated daily-margin observations, improve button contrast and
mobile axes, and expose a full stock row plus meaningful alert status in the
first desktop viewport.

The independent final review cleared all six scored corrections with a ship
verdict; this is a bounded correction review, not a claim of a whole-surface
score. The recorded verdict is
`.impeccable/review/inventory-20261111/verdict-pass-final.md`.

- [x] Record the implemented inventory system in `../apps/pos/DESIGN.md` and
  `../apps/pos/.impeccable/design.json`, scoped to inventory; preserve the
  surrounding POS visual system.

Left: none for this inventory delivery; it was included in the coordinated
VPS release recorded below. All unrelated backend and physical café-device
acceptance items below remain open.

# Current Stage Status

## Completed delivery — Current menu prices in inventory profit report (12 November 2026)

- [x] Show the current final menu price beside each product's historical net
  sales in the Manager gross-profit table.
- [x] Match public-menu visibility and discount rounding; label weighted prices
  per kilogram and keep option fees distinct from the discounted base price.
- [x] Cover percentage/fixed discounts, live catalog price changes, historical
  sales preservation, unavailable/archived products and the expanded empty state.
- [x] Commit and push the test file (`6906676`) and feature file (`c9dadaf`)
  separately. The release also includes the remembered cost-coverage work from
  `a3ceae8`.
- [x] Build and activate the compatible API/contracts/POS release
  `cafe-20261112-c9dadaf`; no schema migration was required.

The table derives current menu base prices from the Manager catalog using the
public menu's fixed/percentage discount and rounding rules. Unavailable products
remain priced when they are still listed in the menu; private, archived and
removed products show that they are not in the current menu. Weighted prices
show a per-kilogram unit and products with options disclose that option fees are
separate. Historical net sales and costs remain unchanged.

Verification: the focused dashboard file passes 14 tests and the complete POS
suite passes 235 tests across 32 files. Contracts pass 18 tests; API/contracts
production builds, POS production build, POS typecheck and `git diff --check`
pass. POS release endpoint and public `/pos` return HTTP 200; release identity
is no-store. API readiness, public-menu API/proxy/page and Prisma migration
status pass; all 50 migrations remain current. API, POS and web services are
active. Browser/device acceptance is not claimed.

Artifact SHA-256:
`da348731d8d33ccd834aa1f06642e594528c62bb458cd1032da8342f4bbaa171`.
PostgreSQL 17 pre-release backup:
`/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261112-c9dadaf.dump`
(SHA-256 `72ad700c173191732856bf2e9648b90ee1dbb45b760c66ddfa1d41186e54d3ce`).
Runtime rollback archive:
`/opt/cafe-menu-release-backups/rollback-before-cafe-20261112-c9dadaf.tar.gz`
(SHA-256 `bd85d7cb811a4d3e29fd471870bf7753c9b9e8832897ac5444289b748803ad2b`).
No product images or environment files were transferred. VPS image storage
remains 32 files / 5,759,237 bytes.

Left: none for this delivery. Browser/device acceptance remains unverified.

## Completed delivery — Inventory visual refresh (11 November 2026)

- [x] Inspect the supplied brief and all four image references; document the
  existing data, selected visual scope, and unsupported metrics in
  `planning/inventory-visual-refresh.md`.
- [x] Add an overview using actual active stock, zero balances, valuation
  completeness, pending consumption and six recent movements.
- [x] Refresh stock/purchase tables, searchable recipe product selection,
  saved-cost preview wording, profit KPIs and product comparisons; preserve
  purchase-first navigation, POS themes, versions, idempotency and confirmations.
- [x] Add focused coverage for unknown/zero stock, safe aggregate display,
  incomplete/negative/zero-sales profit, sorting, table-only search and report retry.
- [x] Complete independent Impeccable critique and apply its actionable findings.
- [x] Finish final POS suite, typecheck/build and browser verification status.

The independent critique and detector pass are complete. Applied draft guards,
stock-read retry on purchases, stock-editor focus, preview request safeguards,
viewport-specific recipe selection, movement labels/units, explicit loss labels,
keyboard-scroll regions and table-scroll cues. Pending-order pagination is
labelled as a lower bound when more results exist.

Browser inventory returned `browser access host is unavailable`. The owner
explicitly replied “Finish without the browser check”; desktop/mobile rendered
acceptance is waived for this task and is not claimed. No database, production
service, release, commit or push was performed.

Verification: the complete POS suite passes 207 tests across 30 files. POS
production build and standalone typecheck pass on Node 24.21.0; diff whitespace
checks pass. Extracted Persian interface copy passes the writing lint with zero
issues. Three independent CLI detector scans returned zero findings. No visual
score after corrections or browser/device acceptance is claimed. The critique
snapshot is `.impeccable/critique/2026-11-11T10-20-43Z__apps-pos-app-components-inventory-workspace-tsx.md`.

Left: none for this authorized local visual refresh. Browser verification was
explicitly waived. Existing backend and SEP Left items below remain unchanged.

## Active delivery — Separate inventory costing from stock turnover

- [x] Update the approved behavior: purchase, recipe, product-costing, and
  gross-profit features remain available before turnover activation.
- [x] Keep full-payment COGS recognition active before turnover while marking
  those records untracked and avoiding stock deductions or pending retries.
- [x] Limit automatic order stock deductions to orders created after the
  permanent Manager turnover activation timestamp.
- [x] Update Manager UI and report messaging for pre-turnover costing.

Implementation is complete. Added the `UNTRACKED` consumption status and its
additive migration, then regenerated the Prisma client.

- Verification: 112 API integration tests pass across inventory activation (9),
  inventory accounting (22), orders (60), and Manager settings (21). The complete
  POS suite passes 192 tests across 29 files. API/POS typechecks and diff
  whitespace checks pass using Node 24.21.0.
- Expanded coverage includes pre-turnover purchase/BOM/report access, full versus
  partial payment, shortages without deductions or pending work, activation
  cutoff, receipt replay without backfill, reversal/repayment/deletion, missing
  costs, staff consumption, saved recipes, and missing legacy snapshots.
- Reset only the authorized isolated test database and successfully applied the
  additive migration there. No development or production database was changed.
- The inventory source, migration, tests, and planning changes were committed
  separately and pushed through `e8fca9d` under the earlier publish request.
- The owner subsequently changed the instruction to local commits only. Release
  preparation stopped. The VPS inspection was read-only; no artifact upload,
  migration, runtime replacement, restart, or activation occurred.

## Coordinated candidate upload — 6 November 2026

- Uploaded `cafe-20261102-36162d7` to VPS `/tmp` and verified SHA-256
  `1f8ddf42dce64624a1d72e5bd2cf5f165c01ae6a1c0f8c7872947589020b34bb`.
- Activation is blocked: its API lacks the `monitor-idle` endpoint present in
  the active terminal-monitor release and used by the installed 0.2.6 bridge.
  The active runtime remains unchanged. Left: decide how to preserve the live
  terminal integration before preparing and validating a compatible release.

## Direct purchase and idle terminal monitor — 2 November 2026

- Owner approved direct SDK purchase after initialization, a one-minute idle-only
  connection monitor, and advisory POS status with age. ADR 0012 updated first.
- Implemented direct purchase and an isolated, once-per-minute connection worker,
  authenticated backend idle guard, shared device serialization, and advisory
  POS status with age and stale/error warnings. Health GET remains passive.
- Verification: 32 focused POS tests and 18 API tests pass; fake bridge lifecycle,
  payment safety, monitor priority/concurrency, host transport and worker guards
  pass. API/POS typechecks and production builds pass.
- Deployed `cafe-20261102-terminal-monitor-026` (API/contracts/POS), archive
  SHA-256 `87264329fc5cac6c3a4b6aefe4bb55d542902588e04bb0792f984c3eb4b15c1c`.
  No schema changes; all 42 deployed migrations were already current. Created
  and validated a PostgreSQL 17 backup and coordinated runtime rollback first.
- Installed bridge 0.2.6 on the cashier; package SHA-256
  `4362f86a1818cf05c9acf7326d7aa215d9b8ac0348579b01fb50dbd7af3969d6`.
  Preserved pairing, financial journals, old version and registered bank DLLs.
  Task Running, initiation enabled, automatic connection check returned 00
  in 2,299 ms. Installed executable/DLL hashes match the package manifest.
- Public release identity, POS page, nine JS assets, readiness, public menu,
  and invalid-signature rejection on the monitor endpoint passed. No purchase
  was initiated during verification.
- Live scheduled samples returned 00 at cashier timestamps 15:35:42.728,
  15:36:42.421 and 15:39:42.289 UTC; observed durations 2,299 / 2,193 / 2,051 ms.
  Listener is only 127.0.0.1:18711, no purchase worker is active, all four VPS
  services are active and API/POS NRestarts are zero. API timing ingestion is
  available again; seven bridge timing records have persisted. Current rollback
  and PostgreSQL backup validated, superseded coordinated copies retired.
- Left: measure the next user-initiated direct purchase on the physical terminal.
  No live charge was initiated for release verification.


## Production timing report — 2 November 2026

- Collected six recent attempts and correlated local monotonic timings with
  VPS order/attempt IDs. Four purchase calls returned 98, one connection test
  returned 03, and one worker reached its 30-second deadline during purchase.
- Report: [2 November timing report](performance/sep-payment-timing-2026-11-02.md).
  Sanitized supporting records and CSV are in `artifacts/sep-timing-20261102/`.
- The monitor release restored API timing ingestion; bridge records now persist.
- Left: inspect worker deadline behavior and address late financial-evidence delivery. No production changes were
  performed while collecting this report.


## 90,000 Toman attempt diagnosis — 2 November 2026

- Attempt `3b525473-8add-4148-aee7-72ebd6845b3b` reached the bridge,
  passed intent validation/device mutex/backend claim/SDK validation/setup.
- Its SDK CONNECTION_TEST returned NON_SUCCESS with response code 68 after
  10,028 ms. No PURCHASE_REINITIALIZATION or PURCHASE_CALL occurred. Worker
  cleanup completed and evidence delivery was acknowledged. The price was
  therefore not submitted through the purchase call.
- Current cashier-to-terminal ping and TCP connection to 192.168.1.101:1197
  succeed. This proves present network reachability, not a successful SDK
  handshake at the time of the attempt. Bitvise being off blocked SSH log
  inspection; the payment bridge itself ran during the attempt.
- On the user-authorized diagnostic retry, the installed connection-only worker
  returned Connected / 00 for terminal 31187710 in 2,245 ms, with cleanup
  successful and paymentEnabled=false. Diagnostic configuration was restored.
- Left: observe the next user-initiated POS payment. The earlier connection-test
  failure was not reproduced; its transient underlying cause remains unknown.
  No purchase was initiated by the diagnostic retry.


## Explicitly authorized test-attempt removal — 2 November 2026

- At the owner's explicit request, manually removed only the 60,000 Toman
  test attempt `ef22d105-0408-4726-ba74-1ac2f1946dd8` from active storage.
  Preserved its full row in `audit_logs` as `MANUAL_REMOVE_TERMINAL_ATTEMPT`,
  with the administrative reason and no asserted financial outcome.
- Confirmed the worker was stopped and the expired attempt had no linked
  settlement before removal. The transaction committed; zero PENDING/UNKNOWN
  attempts remain, releasing the terminal for new POS requests.
- This was a one-off operator-authorized removal; automatic reservation policy
  was not changed. Reopening the payment dialog refreshes its availability.


## POS terminal refresh fix — 2 November 2026

- Terminal preparation and result-confirmation errors stay inside the payment
  dialog instead of triggering global automatic recovery and a hard reload.
- Terminal API requests have a 15-second deadline. Transport exceptions release
  the dialog's busy state and show an inline error.
- The dialog checks the terminal's active reservation across orders before
  offering dispatch, without showing another order's payment actions.
- Verification: all 28 focused transport, terminal, and settlement tests pass,
  including conflict handling, stalled requests, and cross-order reservation.
  POS TypeScript and production build checks also pass.
- Deployed POS-only release `pos-20261102-terminal-refresh-36162d7` to the VPS.
  Archive SHA-256: `daf61fc0f33a75b5cc8863810240216d5eecb0e3d29d0685a930ca6456ea05c2`.
  The source manifest identifies base commit `ea49d8d` and the authorized local
  patch hash; no commit or push was performed.
- Verified the rollback archive and existing PostgreSQL backup TOC before
  activation. Replaced only `apps/pos/.next` and restarted only POS.
  Public `/pos/release` reports the new ID with `no-store`, `/pos` and all nine
  referenced JavaScript assets return 200, and proxied API readiness reports
  database connected. API/POS/web/Nginx are active; POS NRestarts is zero.
- Left: observe the corrected flow on the cashier browser. No live payment was
  initiated during deployment verification.


## Read-only POS terminal failure audit — 2 November 2026

- The latest recorded payment preparation at 12:24:30 UTC returned HTTP 409;
  retries at 12:12:38, 12:12:57, 12:13:10, 12:17:22, and 12:17:26 also
  returned 409. No new terminal attempt was created after the 60,000 Toman
  attempt `ef22d105-0408-4726-ba74-1ac2f1946dd8`, which remains UNKNOWN.
- The unresolved-attempt unique index reserves the bridge across orders.
  The POS checks active attempts only for the current order, so another
  order can offer dispatch while the terminal is reserved elsewhere.
- In deployed commit `27755da`, terminal preparation reports failures to
  the global API recovery handler. That handler schedules an automatic hard
  reload, including for HTTP 409 business conflicts; subsequent failures
  within the recovery episode show the error instead of reloading again.
- VPS access/API journals show timing POSTs returning 404. The active staged
  API release does not include the timing endpoint; bridge 0.2.5 has local
  timings but central timing collection is not operational. Earlier activation
  notes claiming deployed timing support were incorrect.
- At 12:28 UTC, ordinary tables/orders requests also returned 504 and terminal
  config/active requests returned 500. The wider service slowdown is observed;
  its underlying cause is not established by this audit.
- Terminal conflict handling and cross-order reservation display were fixed
  and deployed in the POS release above.
- Left: deploy compatible timing support through an authorized release;
  investigate the wider service
  slowdown. No payment, reconciliation, service restart, or deployment was
  performed during this audit.

## VPS activation and bridge upgrade — 2 November 2026

- Activated the release already staged on the VPS: `cafe-20261101-27755da`,
  commit `27755daeb9e9cee9a50c23e6f4183a9936d15cd9`. The newer candidate
  artifact `cafe-20261102-36162d7` was not transferred.
- Before activation, created PostgreSQL 17 backup
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261101-27755da.dump`
  (SHA-256 `086d31b104a5893a29af298f39d8f7fc1420fcb865999f63d989040396f716a2`;
  `pg_restore --list` passed) and runtime rollback archive
  `/opt/cafe-menu-release-backups/rollback-before-cafe-20261101-27755da.tar.gz`
  (SHA-256 `3bb9f6205d4c731f7938f0c51b58110cc34e0d6182d02e0144b8dc1f6252b15b`;
  `tar -tzf` passed). Retained the active web rollback archive and removed
  superseded database and application rollback archives after validation.
- The post-activation migration check found additive migration
  `20261017120000_settlement_allocation_mode` pending. After the validated
  backup above, applied it; Prisma now reports all 42 migrations current. API
  readiness, public-menu API and
  proxy, `/menu`, `/pos`, and local/public `/pos/release` checks passed. The
  release endpoint returns `Cache-Control: no-store`; API, POS, web, and Nginx
  are active with zero API/POS restarts. All 32 VPS product-image uploads
  remain present.
- Transferred and installed SEP bridge 0.2.5 on the cashier PC. The package and
  installed binaries match SHA-256
  `febce6c062913afa2864f44bb5f0a05ab8b1a6af80f79b68b48f78ee0a373602`. The
  health check reports 0.2.5, `paymentEnabled=true`, `terminalAccess=true`,
  and `manualVerificationRequired=true`. Pairing and attempt journal remain
  present. The VPS flag and cashier switches are enabled; the scheduled task is
  Running and listens only at `127.0.0.1:18711`. No purchase worker or charge
  was active during verification.
- Left: prepare the requested production timing samples after the user confirms
  the total Toman limit and payment count. The public-menu throttled-browser
  visual review also remains outstanding.

## Local release candidate — 2 November 2026

- Published all requested source changes to `main`; `main` and `origin/main`
  currently identify commit `36162d7becba24ff9966c128ad1ccbcc871a4d49`.
- Built local candidate `cafe-20261102-36162d7` for API, contracts, POS, and
  public web. The coordinated archive is
  `.release-artifacts/cafe-20261102-36162d7/run-cafe-release-cafe-20261102-36162d7.tar.gz`
  (138 MB, SHA-256
  `1f8ddf42dce64624a1d72e5bd2cf5f165c01ae6a1c0f8c7872947589020b34bb`). It
  includes the Debian OpenSSL 3 Prisma engine and excludes runtime product
  uploads and build caches. POS build ID is `cafe-20261102-36162d7`.
- Kept the separate disabled SEP bridge 0.2.5 package alongside the release
  (SHA-256 `febce6c062913afa2864f44bb5f0a05ab8b1a6af80f79b68b48f78ee0a373602`).
- The prior candidate `cafe-20261101-27755da` has been activated from its
  existing VPS staging directory. The built artifact for
  `cafe-20261102-36162d7` remains local; no transfer or activation was performed.
- Left: the public-menu throttled-browser visual review remains outstanding.


## Public-menu product image loading — 1 November 2026

- Added a three-request image queue that finishes the active category before
  starting other categories. A new category takes priority after a 200 ms dwell;
  unrelated requests are aborted and resumed later. Completed images are retained.
- Downloaded photos use local blob URLs, preventing rendered cards from bypassing
  the queue or downloading the same image again. The blur clears after image load.
- QR phone authentication now renders before fetching catalog data. Menu data and
  image downloads run in the background while the customer enters their number.
- Added queue, transport, authentication UI, and server-page tests covering these
  scenarios, cancellation, fallback, failures, cleanup, and rapid navigation.
- Verification: all 42 web tests across 10 files, the web TypeScript check, and
  `git diff --check` passed using Node 24.21.0.
- Left: browser visual review on a real throttled connection remains to be done.

## SEP payment timing instrumentation — 1 November 2026

- Corrected the initial review findings. Financial result encoding stays
  compatible with bridge 0.2.4 and legacy saved evidence. Timing uploads use a
  separate signed endpoint and never enter payment evidence fingerprints.
- Added browser preparation/bridge/status round trips and result observation,
  API request-to-response spans, worker SDK factory/pre-purchase durations,
  diagnostic overhead, and local evidence/timing delivery attempt records.
- The external `purchaseCallMs` interval covers the SDK/terminal call. Per the
  user's clarification, terminal display/bank internals are outside scope.
  Network/proxy time remains visible within browser round trips rather than
  being assigned to a specific unobserved network component.
- API financial responses do not await timing persistence. Timing writes have
  bounded queues and DB deadlines; telemetry endpoints acknowledge persistence,
  and browser/bridge retries keep stable IDs. Incomplete and dropped samples
  are documented in [the timing runbook](runbooks/sep-payment-timing.md).
- Verification: focused API integration/signature/persistence checks passed
  17/17 across the integration and final unit runs, focused POS checks passed 10/10, C# legacy/timing HMAC and payment
  safety scenarios passed, and SDK lifecycle fakes passed. Contracts build and
  API/POS typechecks passed. Local Node 25.9.0 emits the Node-24 engine warning.
- Rebuilt the disabled Windows x86/.NET 4.8 candidate
  `run-cafe-sep-payments-0.2.5-x86.zip` (123,147 bytes), SHA-256
  `febce6c062913afa2864f44bb5f0a05ab8b1a6af80f79b68b48f78ee0a373602`.
  The upgrade listener check uses the .NET API available on the cashier OS.
- Left: authorized publication/deployment of API/POS and installation of the
  bridge candidate, followed by collection of actual production timings.
  No production deployment, terminal request, or real charge was performed.

## Main consolidation and VPS release boundary — 1 November 2026

- Consolidated the unpaid-item editing work and the local SEP bridge updates
  into `main`, published as commit `27755da`. The SvelteKit scaffold remains
  separate on `sveltekit` at `79812b4`; it is not part of `main` or the active
  public-menu deployment.
- Removed the other local and remote branches. Only `main` and `sveltekit`
  remain. Existing stashes were left intact.
- The existing API/POS production artifact was built with release ID
  `cafe-20261101-27755da`, checksum
  `6fe11811b4533e5d7d0a341a122f5150a8e6a6717e7d012872446038e71eccfb`, and
  42 reviewed migration directories. It was uploaded and extracted to
  `/opt/cafe-menu-release-staging/cafe-20261101-27755da` for pre-activation
  staging.
- The user then directed that VPS deployment stop. No production database
  backup, migration, runtime swap, service restart, or release-manifest update
  was performed. The existing production release remains active; the staged
  candidate is retained for a later explicit release decision.
- Verification before the stop: API order integration 58/58, inventory 21/21,
  focused POS order-desk 27/27, SEP fake tests 14/14, SvelteKit scaffold tests
  7/7, API/POS/SvelteKit typechecks, and production builds passed. The
  `20261017120000_settlement_allocation_mode` migration is applied locally and
  on the isolated test database.
- Left: production activation is pending. Do not apply the staged migration or
  replace runtime artifacts without a new explicit deployment request.
- Left after activation: Verify rollback and backup handling against the
  production gates: exactly one validated rollback bundle for the previous
  coordinated runtime and one PostgreSQL-compatible, validated pre-release
  database backup; preserve VPS product-image storage and keep the active
  runtime and only verified recovery copies intact.

## SEP SSP1126 / PAX Q80 integration — 26 October 2026

- Phase A repository and payment-flow audit completed. The user explicitly
  approved the bounded scope amendment on 25 October. ADR 0012, scope, prior
  ADR annotations, backend backlog, API inventory, model/constraint planning,
  and production gates now record that approval.
- Recorded the approved amendment, current settlement lifecycle,
  payment-reference constraint, architecture, safety requirements, and Phase B–F
  gates in [the integration audit](planning/sep-ssp1126-integration-audit.md).
- Confirmed the supplied Linux DLL directory, PDF, and IL file exist; assembly
  metadata matches SSP1126 1.4.11.1 and Sep.Logger 1.0.0.2. Windows SDK package
  identity and exact purchase contract have since been inspected and matched.
  Browser transport is confirmed below; the initial Linux public POS HTTPS probe had reset.
- Baseline verification: full POS suite passed 21 files / 146 tests; focused
  API order integration and calculation tests passed 2 files / 49 tests using
  `.env.test` and the authorized isolated database; `git diff --check` passed.
- Phase B implementation is ready: health-only C# 5/.NET 4.8 x86 GUI bridge,
  exclusive IPv4 loopback socket, strict Host/Origin/preflight checks, bounded
  read-only HTTP handling, sanitized rotated logs, clean file-based stop, and
  reviewed login-task installation scripts. No SEP DLL is loaded or packaged.
- Added the explicitly initiated Persian POS diagnostic, unavailable by default
  behind `SEP_BRIDGE_DIAGNOSTICS_ENABLED`. Local HTTP checks confirmed 404 when
  disabled and 200 with the intended markup when enabled. The existing POS
  returned 200. No browser surface was available for visual/runtime interaction.
- Phase B verification: host tests passed 8/8, focused POS diagnostic tests
  passed 15/15, and the full POS suite passed 23 files / 161 tests. POS typecheck
  and production build passed. Mono x86 compilation
  and PE/CLR 32-bit flags passed; the legacy xbuild check passed with its
  unsupported-v4.8-toolset warning. This is not Windows execution evidence.
- Prepared and verified `apps/sep-bridge/dist/run-cafe-sep-health-0.1.0-x86.zip`
  (12,784 bytes), SHA-256
  `6411104c97e93ca14190e9c2212fa5dbb119c63d0b39ccd717d23787b140236d`.
  [The bridge runbook](../apps/sep-bridge/README.md) contains exact build,
  transfer/install/start/stop/inspection/rollback commands and a console health
  diagnostic usable from the existing HTTPS POS without a production release.
- The user approved health-only cashier installation/startup. Transferred and
  verified the approved ZIP, installed under the existing account, and started
  the limited interactive login task. Windows confirms a quiet process and
  only `127.0.0.1:18711` listening. GET returned 200; allowed preflight 204;
  wrong Origin 403; the health host's purchase route 404. Installed binary and
  configuration hashes match. Execution policy remains Restricted; reviewed
  installer commands ran directly through SSH, with no policy change.
- Confirmed Windows 8.1 Enterprise 32-bit, PowerShell 4.0, .NET release 528049,
  and installed Firefox executable version 115.43.1. The Windows HTTPS POS read
  returned 200 without CSP headers/meta in that response. The user then supplied
  actual Firefox 200 responses for both plain and headered health fetches and
  confirmed no VPN/proxy was active. Normal browser transport passes. See
  [Windows verification evidence](runbooks/sep-health-windows-verification.md).
- Phase C groundwork: inspected the three-page PDF and actual DLL metadata/IL;
  documented the direct managed signatures, port, response-only diagnostic
  classification, default-enabled raw vendor logging, and network-active
  Dispose/timeout behavior in [the SDK contract](planning/sep-ssp1126-sdk-contract.md).
  Added the official diagnostic adapter, default-off/effective-logging-off/hash
  guards, serialization through cleanup, and SDK-free fake tests (17/17 pass).
  The one-shot x86 worker has a Global device mutex and a 30-second launcher
  deadline, with raw output discarded unless it matches the diagnostic allowlist.
  Real worker guard checks pass 4/4 without SDK files; direct compilation passes;
  the launcher parses with zero errors in the cashier's PowerShell 4.0. Health
  tests pass again 8/8.
- Prepared the separate disabled diagnostic ZIP (87,509 bytes), SHA-256
  `a71d68a69f63b40923acf4949ac48f521a49eea079e197804f38291990990d56`.
  [Its runbook](../apps/sep-bridge/Diagnostics/README.md) contains build,
  installation, guarded execution, and rollback steps. The approved health ZIP
  remains unchanged. Read-only hashes confirm the Windows SDK matches exactly.
- The user reports the existing tester transaction was entered as 1000 and
  printed as 10000 Rial / 1000 Toman. Read-only native tester inspection finds
  its amount text passed unchanged to PcStarterPurchase. Preserve that observed
  setup-specific calibration; no x10 conversion or purchase is implemented.
  The inspected SDK does not visibly populate PaidAmount, so automatic posting
  must remain behind returned-amount verification or audited manual reconciliation.
- Verified clean Windows health stop, failed health read while stopped, then
  restart and health 200. The health task is left running. Actual next-login
  startup and browser offline/recovery remain untested.
- The user approved the separate diagnostic installation and one device test.
  Installed the verified package and ran ConnectionTest once: Connected, code
  00, terminal 31187710, cleanupFailed=false, launcher exit 0. The worker exited,
  diagnostics were disabled again, vendor logging remains off, and all nine
  existing vendor log files have unchanged metadata. Original DLLs and COM
  registration were preserved; the health task still runs. See [device-test
  evidence](runbooks/sep-diagnostic-windows-verification.md).
- Phase D decisions: Staff and Managers may explicitly reconcile uncertain
  payments with audit. Terminal-assisted multi-card payments use separate
  partial settlements, one terminal charge per settlement; cash/card-transfer
  alongside that charge remains supported. Existing manual workflows remain.
- Phase D local implementation complete: durable attempt reservations,
  immutable checkout snapshots, signed intent/claim/result contracts, strict
  evidence validation, audited Staff/Manager reconciliation, and reuse of
  atomic settlement posting. Additive migration applied to local development;
  fresh isolated test reset passed. Full isolated API suite passed. Final focused
  terminal suite passes 12 integration + 2 shared-signature tests, including
  simultaneous reconciliation, reservation/manual-settlement races, transfer
  guards and audit-failure rollback.
- Phase E local implementation complete in the existing settlement sheet:
  explicit opt-in charge, authorized amount, backend status recovery, no automatic
  redispatch, Persian uncertainty/reconciliation controls, and separate amount
  settlements for multiple bank cards. Existing cash/manual/split/historical
  behavior is covered. Full POS suite passes 25 files / 171 tests. Both API/POS
  typechecks and production builds passed.
- Phase F local preparation complete: SDK-free fake payment lifecycle tests,
  three shared C#/TypeScript HMAC vectors, 8 health-host tests, 17 diagnostic
  cases, 4 financial-host HTTP checks, 4 diagnostic + 4 purchase-worker guard
  checks without SDK files, and a fake-only CI workflow. Windows financial host
  and isolated worker compile as .NET 4.8 x86 GUI executables; PE/CLR flags,
  archive contents and manifest hashes verified. Prepared disabled financial ZIP
  `run-cafe-sep-payments-0.2.0-x86.zip`, 108,112 bytes, SHA-256
  `f5c30e524d6642307150f6ece195130dea885205b7ada622a2939fc56fdf09e7`.
- [Financial bridge runbook](../apps/sep-bridge/Payments/README.md) includes
  reproducible build/transfer/install/pair/configure/start/stop/inspection and
  rollback commands. Restricted-policy inline command generation was checked
  below the Windows command-length limit, without executing those new commands.
- Published coordinated disabled release `cafe-sep-75a2f4a` from commit
  `75a2f4acb39ee500e3dd4741289f1d419cb07c1e`; all 84 changed files were pushed
  to `main` as individual commits. The POS build ID and public `/pos/release`
  both report `cafe-sep-75a2f4a`. Artifact SHA-256:
  `94c0bb859479a3671205ed40efb9b1ad6d42af3d60afb7444406f402ec6a284c`.
- Production backup
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-sep-75a2f4a.dump`
  was produced with PostgreSQL 17 and passed `pg_restore --list`. Runtime
  rollback archive
  `/opt/cafe-menu-release-backups/rollback-before-cafe-sep-75a2f4a.tar.gz`
  passed `tar -tzf`. Migration `20261025120000_sep_terminal_attempts` was
  applied before API activation; all 41 migrations are current.
- Public `/api/public-menu`, `/menu`, `/pos`, `/pos/release`, and the POS API
  readiness proxy returned expected HTTP statuses. `/pos/release` returns
  `Cache-Control: no-store`; API and POS services are active with
  `NRestarts=0`; no service error logs appeared during release verification.
  `SEP_TERMINAL_ENABLED` remains unset and therefore defaults to false. No
  pairing key was provisioned, no financial bridge was installed, and no real
  payment or terminal configuration change occurred.
- Left: complete cashier-PC financial bridge installation and protected
  pairing, then perform target-machine DPAPI/TLS, POST/preflight, deadline,
  mutex, restart/login, and recovery acceptance. After café setup, terminal
  activation can use the existing backend environment flag and Windows bridge
  configuration; it does not require another code release. Keep automatic
  financial posting behind audited reconciliation until the SDK's approved
  amount field is independently verified. Authorize any real payment test
  separately and specify its order and amount.

## Public-menu item visibility — 24 October 2026

- Added a product-level catalog control in the POS to show or hide an item
  from the public menu while keeping it available for POS order entry.
- Reused the existing persisted `isPublic` field and public-menu filtering;
  no database migration is required.
- Rebuilt the ignored local contracts output, which had rejected `isPublic`,
  then restarted the local API and POS dev servers so they load the updated schema.
- Verification: the full isolated API suite passed, including the 21/21
  administration tests and visibility/order flow; POS catalog tests passed
  6/6 and the full POS suite passed 146/146; API and POS typechecks passed.
- Left: a real browser interaction could not be run because this session has no
  browser surface; the API path and POS editor submission were verified in tests.

## Staff catalog, payment history, and settlement permissions — 22 October 2026

- Approved behavior: Staff and Managers can manage catalog/prices and catalog
  sale discounts, and browse payment history; accounting summaries stay
  Manager-only. Staff and Managers can correct or reverse settlements.
- Reversal reasons are optional by default. A Manager-only setting can require
  a reason for reversals; tender corrections never require one.
- Added the persisted Manager-only reversal policy toggle, Staff API/POS
  access, Staff catalog/payment navigation, and route and UI regression tests.
- Review follow-up: fixed Staff table names on older unpaid orders using the
  operational table API, and retained the selected payment-history filter after
  reversal, correction, or deletion. Replaced a premature reversal-button
  assertion and added navigation, API transport, policy rejection/retry, and
  partial-amount correction regression coverage.
- Verification: API and POS typechecks passed; POS passed 21 files / 145 tests.
  The complete isolated API suite passed during implementation; post-review
  focused API checks pass 44 order tests and 20 administration tests. The 3
  image tests also passed during implementation. The local development
  migration and isolated test reset both applied the new field successfully.
- Release verification: API build passed; the isolated API test runner exited
  successfully; contracts passed 4 files / 18 tests; POS typecheck and all
  21 files / 145 tests passed. The production POS build used
  `cafe-20261022-e30d1fd`.
- Published 26 per-file commits to `main` and `origin/main` at
  `e30d1fd42dd1450c7cd5fdf6b5fc82dc8353fbd1`.
- Activated coordinated API/contracts/POS release `cafe-20261022-e30d1fd` on
  22 October. Artifact SHA-256:
  `36cae2e6befbd52c5df3779403cf7ef3e2b8562f30bb7743160d5612fc277af6`.
  Migration `20261022120000_staff_settlement_permissions` is applied; all 40
  migrations are current. API readiness, API menu, public menu proxy, `/menu`,
  `/pos`, and local/public `/pos/release` passed. The menu returned 16
  categories and 141 products; the release endpoint returned the new ID with
  `no-store`. API, POS, web, and Nginx are active; API/POS `NRestarts=0`; no
  recent API/POS error logs were present.
- Pre-release database backup validated with `pg_restore --list`:
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261022-e30d1fd.dump`.
  Runtime rollback archive validated with `tar -tzf`:
  `/opt/cafe-menu-release-backups/rollback-before-cafe-20261022-e30d1fd.tar.gz`.
- Remote branches: `main` only. Left: local branch
  `fix/partial-item-unpaid-edit` remains attached to an existing worktree with
  uncommitted changes; preserve that worktree until those changes are safely
  consolidated, then remove the branch.

## POS palette and compact-control refinement — 17 October 2026

- Refined the POS color tokens, product-picker spacing, and live table status
  labels for the current café interface.
- Verification: POS suite passed 21 files / 129 tests, POS typecheck passed,
  and the production build completed with `POS_RELEASE_ID=pos-20261017-f28c430`.
  pnpm reported its Node 25 engine warning; the build and test commands execute
  with Node 24.21.0.
- Published commits `14c13af`, `9147d4f`, and `f28c430` to `main` and
  `origin/main`.
- Activated the POS-only artifact on 17 October. Archive SHA-256:
  `1472d103d1c98fc376bef10df8389738ec4301731cd43ef719f5fced72355c81`.
  The validated rollback archive is
  `/opt/cafe-menu-release-backups/pos-before-pos-20261017-f28c430.tar.gz`.
  Local and public `/pos/release` returned the release ID with `no-store`,
  public `/pos` returned HTTP 200, `cafe-pos.service` is active with
  `NRestarts=0`, and no recent POS error logs were present. API, web, and Nginx
  remained active.

## POS polish and scrolling follow-up — 16 October 2026

- Applied the explicitly requested Impeccable polish on
  `codex/pos-polish-scroll-performance`, preserving the current POS design,
  Persian copy, financial behavior, and the existing deployment notes below.
- Removed the viewport-fixed gradient attachment across POS surfaces, themed
  native scrollbars, and added shared visible keyboard focus for links and
  disclosure summaries.
- Coalesced category scrollbar measurement and product-option popover
  positioning to one animation frame, canceling pending work on cleanup.
  Popover state no longer updates when its coordinates are unchanged; product
  grouping is memoized across scroll-driven order-editor updates.
- Corrected mobile RTL category scrolling: thumb anchoring, negative scroll
  offsets, wheel direction, pointer mapping, and PageUp/PageDown/Home/End.
- Verification: all 21 POS test files / 129 tests pass, POS typecheck passes,
  and `git diff --check` passes. The new popover regression reproduces 20
  immediate layout reads before the fix and one scheduled read afterward;
  a second regression covers RTL wheel/keyboard and thumb synchronization.
  Existing pnpm Node 25 engine warning remains.
- Local browser checks covered table board, order entry, drawer, accounting,
  catalog, Settings, and inventory at representative 1280, 874, and 390 px
  widths, including both themes. Inspected screens have no page-wide
  horizontal overflow; mobile category Home/End and thumb position agree;
  final browser warning/error log is empty. No business records were saved.
- Left: check scrolling on the actual café computer. These changes address
  measured scroll-event work and a plausible shared repaint cost; café-device
  smoothness has not been established.
- Published branch `codex/pos-polish-scroll-performance` with one commit per
  changed file. The production POS build `pos-20261016-76dbe2f` was uploaded
  with live SFTP progress and activated by swapping only the POS `.next`
  output. The uploaded archive SHA-256 matched the local artifact.
- Before activation, `/opt/cafe-menu-release-backups/pos-before-pos-20261016-76dbe2f.tar.gz`
  was created and validated. Local and public `/pos/release` return the new
  release ID; public `/pos` returns HTTP 200; `cafe-pos.service` is active with
  `NRestarts=0`. API, web, PostgreSQL, and uploaded product images were not
  changed.

## Coordinated VPS activation — 16 October 2026

- Activated `cafe-20261016-a10c5ab` from clean published `main` at
  `a10c5ab5f3efa9874c3e9d03f9adb8562e24fc0e`. This replaces the running
  8 October API/menu plus 12 October POS receipt release and includes the
  previously prepared `cafe-20261015-b6f0c53600` features and all later
  application edits through the published commit.
- Fresh verification passed: API 21 files / 151 tests, POS 21 files / 127 tests,
  public menu 2 files / 10 tests, all package typechecks and production builds,
  and 11 localized/international phone normalization samples. pnpm emitted its
  existing Node 25 engine warning; the VPS runs Node 24.21.0.
- Uploaded one 18.8 MB archive with live SFTP percentage/speed/ETA output.
  Archive and staged-file checksums passed. The artifact includes the Debian
  Prisma engine, matching contracts, schema and all 39 migrations, and immutable
  POS build/release identity. Development caches, environments, local uploaded
  images, and unused image originals were excluded; unchanged static assets
  were compared by checksum and retained.
- Validated fresh PostgreSQL custom-format and coordinated runtime backups.
  Applied the nine reviewed pending migrations before starting the new API;
  Prisma reports all 39 migrations current. No production reset or seed ran.
- Direct readiness, menu API, menu proxy, public HTTPS menu/POS/release, logo,
  and Anton font probes passed. Catalog data/prices match the pre-release
  snapshot; API and proxy agree after their documented DTO transformation.
  Uploaded image checksums are unchanged. All three services are active with
  `NRestarts=0` and no error-level release logs.
- Inventory remains inactive (`inventoryActivatedAt` is null), with zero
  consumption and movement rows. Production retained 2,005 orders, 1,985
  settlements, and 181 catalog products at verification time. Inventory
  activation remains an explicit permanent Manager action.
- Runtime identity and source-file hashes are recorded in the VPS
  `/opt/cafe-menu/release-manifest.json`; rollback and database backups use
  `before-cafe-20261016-a10c5ab` names under `/opt/cafe-menu-release-backups`.
  Existing device/visual follow-ups are unchanged.
- Left: rotate obsolete VPS backups to the production-gate retention limit.
  Automatic approval review rejected deleting the older backup archives and
  duplicate previous-runtime staging directory as beyond deployment
  authorization. All old and new backups remain intact pending explicit
  cleanup approval; application activation and verification are complete.

## Main branch consolidation — 16 October 2026

- Consolidated all pending API, POS, public-menu, contract, migration, asset,
  review-note, and planning edits into `main`, publishing each file separately.
- Fixed the Manager card typecheck error by making its unused hint optional
  and omitting the empty hint paragraph. All workspace package typechecks pass;
  this supersedes the missing-hint/typecheck blockers recorded below.
- Fresh verification: isolated API suite passed 21 files / 151 tests,
  POS passed 21 files / 127 tests, public menu passed 2 files / 10 tests,
  and `git diff --check` passed. POS tests passed again after the hint fix.
- Verification used Node 25.9.0; pnpm warned that the project requires Node 24.
  Existing device/visual follow-ups remain as recorded. This consolidation
  does not change the separate production activation status.

- 16 October: added the selected service-bell ripple treatment to waiter-call
  arrival: two staggered signal arcs settle in about one second, with stronger
  inset press feedback on «رسیدگی». Table numbers stay fixed; reduced motion
  suppresses the signal arcs. Browser inspection confirms the staggered timing
  and that both arcs become invisible afterward; desktop/mobile layouts reviewed.

## Waiter-call tile refinement — 16 October 2026

- Restored the normal table-number size during pending waiter calls, added a
  shadow and foreground layer to the response button, and shortened its visible
  label to «رسیدگی». Reviewed in the local POS with table 3's pending mock call;
  the number retains its normal size and the button stays visibly separated.
- Follow-up: the response button overlays the full-height tile instead of
  reserving a footer row, preserving the number's normal vertical position.
- Delight: replaced the warning triangle with a service bell, added a single
  bell arrival cue and brief shadow emphasis, and strengthened response-button
  hover, press, and keyboard-focus feedback. Reduced motion removes movement.
  Desktop/mobile review completed; tightened the call timer to keep it on one
  line at narrow widths. Live arrival timing still needs operator acceptance.

Last reconciled: 15 October 2026. This file is the active completion checklist;
implementation history belongs in Git and feature-specific records, not in a
second chronological backlog.

## Promotional picker visual update — 16 October 2026

- Matched the reference's compact two-column category rows, stacked counts,
  search/category toolbar, selection tint, and footer without item images.
  Category checkboxes select eligible source products; individual selection,
  guarded dismissal, and save behavior remain available.
- Visual review at 903×581 completed. Focused catalog tests pass.
  POS typecheck remains blocked by existing test query typing errors and
  the missing Manager panel hint. Narrow-screen device acceptance remains open.

## Stage Status

| Stage | Status | Notes |
| --- | --- | --- |
| 0 — Scope and domain baseline | Complete | Scope, ADRs, ERD, API inventory, database constraints, and conventions are documented. |
| 1 — Database and backend foundation | Complete | Schema, migrations, bootstrap, test database, health checks, and fresh-environment rehearsal are complete. |
| 2 — POS backend | Complete | Orders, payments, discounts, deletion, receipts, audit, and backend coverage are implemented. |
| 3 — QR-menu backend | Complete | Public browse-only APIs, search/filter, pricing, availability, and response boundaries are implemented. |
| 4 — QR-menu frontend | Complete | Public menu implementation, responsive states, assets, and recorded browser verification are complete. |
| 5 — Public-menu deployment preparation | Complete | Release and recovery procedures are recorded. |
| 6 — Public-menu VPS deployment and pilot | Deployed; pilot follow-up resolved | The menu is live and the limited-pilot follow-up is resolved. |
| 7 — Shared POS foundation | Complete | Shared Staff/Manager POS, table/order/payment/receipt flows, waiter calls, and recovery are in café use. |
| 8 — Manager capability backend | Complete | Catalog, Staff/settings, payment history, accounting, audit, and reversal APIs are implemented. |
| 9 — Manager panels in shared POS | Complete | Role-gated Manager workspace and its panels are in café use. |
| 10 — Full-system hardening and POS pilot | Complete | The café has used the menu and POS in live operation for one month; browser/device, printing, security, release, and production-readiness work is closed. |
| 11 — Inventory costing baseline, schema, contracts, and migration | Complete | Approved scope, relational model, constraints, contracts, forward migration, generated client, and isolated migration rehearsal are complete. |
| 12 — Purchases, valuation, recipes, settlement, and reconciliation | Complete | Manager inventory APIs, order-cost snapshots, payment recognition, whole-order consumption/retry, count reconciliation, corrections, and isolated integration coverage are implemented. |
| 13 — Manager inventory panels and gross-profit reports | Complete | Manager stock, purchases, recipe costing, counts, history, and bounded gross-profit reporting are connected to the protected APIs. |
| 14 — Inventory integration and operational verification | Complete | API, POS component, authorization/DTO, P2 management, expanded browser, migration-upgrade, and isolated backup/restore checks pass. |
| 15 — Menu-option recipe configuration | Implementation complete; focused regression verification remains | Product-first single-panel UI, option-level full recipes, API resolution, contracts, generated client, and local development migration are in place; API/POS typechecks and the live Manager screen pass. |
| 16 — Customer-facing menu item notes | Complete | Manager catalog storage/API and menu popup support are implemented. Manager create/edit/clear, authorization, public response, and live POS-to-menu browser checks pass. |
| 17 — POS product selection refresh | Corrected card layout implemented and verified; unrelated POS typecheck blocker remains | Persistent inline choices, per-card configurations, icon add actions, anchored option popovers, and a custom category-list scrollbar are implemented; focused interaction tests and responsive browser checks pass. |

## Payment dialog clarification — 16 October 2026

- Independent design and evidence critique completed: 26/40. Default desktop
  and mobile dialogs fit. Follow-up findings: zero-tender readiness, Persian
  amount normalization, touch targets/disabled cues, mixed-tender adjustment
  behavior, and table identity. No payment was submitted during review.

- [x] Clarified selected-item/payment amount labels, unpaid quantity context,
  and the record-payment action. The second wording pass uses «اقلام این پرداخت»
  and separates unpaid counts from historical recorded counts.
  Single-method mismatches now show guidance
  and distinguish a remaining amount from an excess. Payment rules are unchanged.
- All 13 focused settlement tests and desktop browser review pass; mobile
  acceptance remains pending. POS
  typecheck remains blocked by the existing missing `hint` prop in
  `manager-workspace.tsx:893`.

## Product editor redesign — 16 October 2026

- [x] Applied Impeccable layout/typeset refinement to all product editor tabs:
  name-first form order, grouped status switches, explicit upload/preview/archive
  groups, consistent type roles and supported font weights, 16px inputs,
  readable Persian helper rhythm, narrow-screen stacked option fields, and
  footer safe-area spacing. Existing product behavior and copy are preserved.
- Current verification: layout/type detector scans and diff check are clean;
  desktop/mobile browser checks show no overflow in the inspected panels.
  Catalog tests pass 5/5 and focused image-upload progress passes 1/1.
  The wider Manager suite has two payment-history control failures outside
  this surface; POS typecheck retains the existing Manager missing `hint` prop.

- [x] Replaced the narrow product drawer with a centered cream/olive dialog,
  live product summary, four accessible tabs, accordion option groups, a split
  image-management panel, and fixed Save/Cancel actions. Existing product,
  shared-option price, override, discount, upload, and archive rules are retained.
- [x] Desktop and 390px mobile browser layout reviewed. Draft values survive
  tab changes; keyboard tab navigation has focused regression coverage.
- Verification: catalog and Manager tests pass 21/21, including image-upload
  progress through the new image tab. The broader POS run still has the
  existing order recovery test failure. The Manager missing `hint` typecheck
  error remain outside this change. No café records were saved during review.

## POS product selection refresh — 16 October 2026

- [x] Catalog category rename layout now places the name above equal-width
  Save/Cancel actions. Switching categories closes the previous editor and
  discards its unsaved draft. All three focused catalog tests pass.
  Browser acceptance remains pending: local verification encountered a Manager
  workspace compile error and an unavailable API on port 3001. POS typecheck
  also reports the existing missing `hint` prop in `manager-workspace.tsx`.

- [x] Correct the reference interpretation: show short option groups and existing
  shot variants inside cards immediately; selections never expand the grid.
- [x] Keep independent configurations per product/variant, icon-only add actions,
  accessible required/optional radio and checkbox controls, and tile quantity controls.
- [x] Portal complex groups beside their card, with search, internal scrolling,
  a fixed action footer, viewport repositioning, and close/Escape/outside handling.
- [x] Default available coffee-line choices to ۵۰/۵۰ and existing shot variants
  to دبل, while preserving explicit cashier changes per variant.
- [x] Replace the tile add action with minus/count/plus after adding its current
  configuration; synchronize with draft order quantities and restore add at zero.
- [x] Hide the browser scrollbar on the category list and use the POS custom
  scrollbar in both table and takeaway orders, positioned clear of category
  labels on desktop and along the bottom of the horizontal list on narrow
  screens.
- [x] Verify 26 focused product-picker/order-desk tests. Browser checks cover
  the real grid at 390 px, long-option fixtures at 1280×720 and 390×844,
  stable grid coordinates, no horizontal overflow, and lower-edge placement.

Left: the POS-wide typecheck is blocked by an existing missing `hint` prop in
`manager-workspace.tsx`; the changed product-selection files have no type errors.
Lint was run and its errors remain non-blocking under the project instruction.

## Active delivery — Inventory activation and coordinated VPS release

- [x] Add permanent Manager activation, inactive API/UI states, and guards for
  every inventory order/payment hook. Exclude orders created before activation.
- [x] Verify activation authorization, permanence, absence of inactive writes,
  and the pre-activation order boundary with the isolated test database.
- [x] Build and deploy the coordinated schema, ORM, API, POS, and menu release
  with inventory inactive, verified database/runtime backups, and public probes.

## Unpaid items after payment by item — 17 October 2026

- [x] Allow reducing quantities, editing notes, and removing entirely unpaid
  items from a partially paid order when every active payment used item
  quantities. Keep settled lines and amount-payment orders protected.
- [x] Persist payment allocation mode without guessing ambiguous historical
  modes. Preserve settlement and inventory references, and close/free orders
  when removing the final unpaid item settles the remaining balance.
- [x] Verify API/payment invariants, POS save/recovery behavior, and the
  additive migration; record results here.

- Implementation is included in `main` commit `27755da`. Removing the last
  unpaid line closes the order, releases a table and its guest context, and
  recognizes inventory only for retained items. Removed snapshots are audited;
  items referenced by historical settlements or inventory cannot be deleted.
- New settlements store `ITEM_QUANTITY` or `AMOUNT`; tender corrections retain
  the original mode. Migration `20261017120000_settlement_allocation_mode`
  is applied to the local development database and the isolated test database.
  Historical fractional allocations are marked `AMOUNT`; ambiguous historical
  modes stay unknown and keep the editor locked.
- Edits that would change a posted item's share of an order discount or lower
  the order total below its existing payments are rejected atomically.
- Verification: affected API order/inventory suites passed 74/74, followed by
  15/15 focused final regressions, including the two added mixed-payment and
  concurrent removal/payment cases. All 40 focused POS order-desk/payment
  tests, API/POS/contracts typechecks, Persian copy checks, and `git diff
  --check` pass. The existing-data migration rehearsal ran in a temporary
  schema inside `cafe_management_test`; no additional test database was used.
- The wider POS run encountered the unchanged Manager finance test's 5-second
  timeout, which also occurs when that test runs alone. This remains outside
  the order-item change. Production activation remains pending, as recorded in
  the main-consolidation status above.

## Completion Record

- 16 October: the payment reconciliation summary now appears after staff add
  another payment method. The shared settlement sheet applies this to table
  and takeaway payments.

- 16 October: corrected conflicting tender-grid rules so the payment amount
  fills the available row width, including split tenders and mobile layouts.
  Corrected selection-button padding and tick dimensions to center the icon.

- 16 October: reduced the payment panel to a compact 520 px maximum width,
  tightened rows and totals, and matched the quantity stepper to the reference
  with warm filled end buttons, a thin enclosing border, and a centered count.

- 16 October: payment panel now follows the supplied cream-and-sage reference,
  with a larger heading and payable total, selectable item rows, left-side
  quantity controls, compact tender rows, and a reconciliation summary with
  the remaining tender balance. Existing settlement and correction flows are
  preserved. All 13 focused payment tests pass; local browser review covers
  the panel and totals. POS typecheck remains blocked by the existing missing
  Manager `hint` prop.

- 16 October: takeaway orders now reuse the occupied-table summary component
  with identical header, quantity badges, settled/unsettled rows, balance, and
  payment/receipt actions. The edit action opens the existing order editor;
  saving returns to the summary. Takeaway summaries omit table transfer.
  Focused order-desk tests pass 19/19; browser review confirms the shared
  panel presentation. POS typecheck retains the unrelated Manager `hint` error.
- 16 October: takeaway mode now uses the same compact header pill as selected
  tables, with its order context and close action. The duplicate takeaway box
  above product categories is removed; closing returns to the table board and
  protects unsaved drafts through the existing leave-order dialog.
- 16 October: selected table context now replaces the header mode switch with
  a compact RTL sage pill and close action. The selected pill uses the
  supplied single-row dark sage reference, without the redundant hall label. Removed the duplicate table box
  from the product sidebar. Closing reuses the existing unsaved-change dialog
  and returns to the table board. All 26 focused order-desk/product-picker
  tests pass; local browser review covers the reference and narrow layouts.
  POS typecheck remains blocked by the existing missing Manager `hint` prop.

- 16 October: POS catalog categories now follow their source or promotional type.
  Source categories appear in POS and promotional categories stay menu-only.
  Removed category visibility controls from the catalog panel, moved rename and
  delete actions into the selected category row, removed category type labels,
  and replaced the actions with icon buttons. The drag handle stays in a fixed
  left-side slot in RTL rows, and the selected category keeps its name, actions,
  and handle on one line at every sidebar width. Category deletion archives
  either category kind while retaining its history. The local POS layout was
  visually reviewed at 874×581.
- 15 October: bar-ticket item quantities use a rounded box beside the item
  name, with a dark outline for thermal printing. Selected options use heavier
  text. The changes remain local; VPS deployment is on hold.
- 15 October: product categories fit columns automatically within a flexible
  sidebar. The layout adapts to available space without a fixed desktop-width
  cutoff; compact mobile screens retain the horizontal category list.
- 15 October: the existing-order editor recalculates the order total in place
  as saved quantities and newly added items change, using saved price snapshots
  and the order's existing item and order discounts.
- 15 October: changed elapsed time on POS order/table tiles and waiter-call
  labels to zero-padded `HH:MM`.
- 15 October: refreshed the POS table board with the Warm Sage Cream palette:
  a softly lit cream canvas, warm ivory available tables, and graduated sage
  states for occupied tables and active orders. The active channel control now
  uses the same sage gradient. The local POS browser view was visually reviewed.
- 15 October: gave pending waiter-call tiles a dedicated status area and action
  footer. The table number no longer competes with the alert icon, and the
  full-width response action retains a usable touch target. Reviewed at the
  local POS widths 837×581 and 390×844.

Stage 10 closed on 12 October 2026. The café has used the menu and POS in live
operation for one month, completing browser/device acceptance, printing,
security, release, and production-readiness work. Stage-specific test,
migration, security, performance, and pilot evidence is retained in the linked
feature records and implementation notes below.

- 15 October: reduced the POS page's outer padding, the gap between table tiles,
  and the spacing between the selected-order panel and table grid. The updated
  layout was visually reviewed in the local POS browser. The top bar now matches
  the full POS workspace width instead of extending beyond its side edges. On
  narrower screens, long order-item lists are height-limited and scroll within
  the order panel. Expanding a saved item gives its selected row stronger
  contrast while leaving unselected rows unchanged. The payment modal's
  confirmation button is labeled «تسویه». The occupied-table panel separates
  settled and remaining quantities into distinct rows, puts settled rows last,
  and marks them with reduced opacity and a subtle strike line. Its header now
  gives the table identity more weight and places payment status below it in
  place of elapsed time. The compact header and close control follow the
  attached receipt-inspired layout, and the list uses subtle row separators,
  receipt-like alignment, and a compact built-in scrollbar. The fixed footer
  keeps payment, common actions, and the quieter transfer action visible. The
  panel now uses the POS sage palette for selected-order cues and a tighter
  footer to give the receipt list more vertical room.
- 15 October: replaced the Manager drawer entry with direct Settings, Accounting,
  Menu and Products, and Inventory entries. Settings now contains the nested
  Café Settings, Tables, and Audit tabs; legacy saved Manager workspace state
  opens Settings.
- 15 October: compacted the payment-history date, shift, and clock filters into
  one row at tablet widths, removed the payment-history hint, and added an
  explicit «همه» order filter.

## Stage 11 Completion Record — Inventory Costing Baseline

- [x] Approve the inventory-costing and gross-profit scope, business rules, and
  delivery boundaries in `docs/planning/inventory-costing.md`, `scope.md`, and
  ADR 0011.
- [x] Add the Prisma models, reviewed constraints, and forward migration for
  stock, recipes, purchases, valuation, counts, order costing snapshots, and
  pending consumption.
- [x] Add validated shared contracts and the Manager API inventory for the
  stock, purchase, recipe/costing, count, movement-history,
  pending-consumption, and profit-report workflows.
- [x] Apply the migration to the authorized isolated test database. All 31
  checked-in migrations apply successfully through
  `20261012110000_inventory_costing`.

Left:

- None. Prisma validation and generation, contracts/API typechecks, and the
  isolated test-database migration reset pass.

## Stage 12 Completion Record — Inventory Operations And Payment Recognition

- [x] Implement Manager stock-item, purchase, recipe, costing-configuration,
  and recipe-preview APIs with version and authorization checks.
- [x] Implement opening/physical inventory counts, append-only movements,
  moving-average balance updates, idempotent purchase posting, and pending
  consumption retry.
- [x] Snapshot order-item costing and integrate full-order payment recognition,
  all-or-nothing consumption, shortage handling, count reconciliation, and
  exactly-once stock restoration on reversal/deletion.
- [x] Audit stock/cost changes and confirm Staff, receipt, and public-menu
  responses expose no cost or margin information.

Left:

- None. Contracts build, API typecheck, inventory integration (4/4), existing
  order integration (41/41), and `git diff --check` pass.

## Stage 13 Completion Record — Manager Inventory And Gross-Profit Reports

- [x] Add Manager inventory panels for stock items, purchases, recipes and
  product costing, recipe preview, physical counts/reconciliation, movement
  history, and pending consumption.
- [x] Add bounded Tehran-calendar gross-profit reporting for per-product and
  café net sales, theoretical COGS, coverage, gross profit/margin, and
  inventory-based consumption estimates.
- [x] Connect the report and inventory views to Manager-only API contracts;
  keep costs and margins out of Staff, receipt, and public-menu responses.

Left:

- None. Contracts build, API/POS typechecks, the POS suite (19 files, 96 tests),
  inventory integration (6/6), orders integration (41/41), and the remaining
  API integration files pass. Report checks cover discount allocation,
  reversal restatement, pending-order variance handling, and zero-sales margin.

## Active Completion Checklist — Inventory Costing Stage 14

- [x] Allow a new active recipe to reuse an archived recipe name while keeping
  the archived recipe's original name available in retained history and DTOs.

- [x] Extend inventory integration coverage for a multi-ingredient shortage and
  whole-order retry, purchase-return valuation/idempotency/over-return, and
  aggregate café gross-margin and incomplete-cost reporting. The expanded
  inventory suite passes 17/17 tests against the isolated test database.
- [x] Run inventory integration, order/payment, authorization, contract, and
  API response-boundary checks against the isolated test database.
- [x] Measure purchase posting, receipt-time pending-order retry, count posting,
  and bounded gross-profit report timing. Results are in
  `docs/performance/inventory-costing-response-times.md`.
- [x] Verify representative Manager inventory operations and the
  paid-order-to-report journey in an authenticated browser session.
- [x] Add exact fractional valuation, count eligibility and adjustment,
  correction and reconciled-restoration, incomplete-cost, Manager
  authorization/DTO, P2 management/history/validation, and focused
  inventory-workspace component scenarios.
- [x] Extend authenticated browser verification across purchase returns,
  recipe configuration and option-adjusted preview, physical-count values,
  movement history, report filtering, and invalid date-range recovery.
- [x] Rehearse an upgrade from the preceding 30 migrations to the inventory
  migration on `cafe_management_test`, preserve an existing row, and confirm
  the database is current at all 31 migrations.
- [x] Complete the custom-format backup and clean restore rehearsal for the
  inventory migration. The backup validated, the test database restored, all
  31 migrations were current, and paid-order, tender, audit, and inventory
  fixtures were preserved.

Left:

- None.

Verification:

- The full API package suite passes after resetting `cafe_management_test` and
  applying all 31 migrations. The inventory integration file passes 17/17.
  Added precise half-up movement-value assertions, multi-ingredient count
  eligibility, physical adjustment history, reversed reconciled-restoration,
  no-costing coverage, all Manager-only read/write route checks, response
  schema parsing, and stock/purchase/count P2 lifecycle validation. The UI now
  has seven focused inventory-workspace tests; that file passes 7/7 after the
  critique fixes. The earlier full POS suite passed 101/101, and API/POS
  typechecks pass.
- Expanded browser checks were read-only against local café data. The purchase
  return form opens and cancels without posting; Espresso Single costing loads,
  a valid option returns a complete 405-Toman preview; physical counts show
  tracked balances and retained count history; movement history filters by
  item; and the report rejects a reversed date range in place, then recovers
  when the valid dates are restored. The representative paid-order report
  still shows 185,000 Toman sales, 405 Toman recognized cost, 184,595 Toman
  gross profit, 99.78% margin, and zero pending consumption. Its 404-Toman
  inventory-period consumption remains explicitly estimated; the 1-Toman
  variance is not asserted as exact actual COGS.
- The isolated upgrade rehearsal passed on `cafe_management_test`: migrations
  1–30 were applied, existing category data survived, and
  `20261012110000_inventory_costing` applied as migration 31. A read-only
  `prisma migrate status` confirms all 31 are current. The custom-format backup
  validated and restored successfully; post-restore checks confirmed the
  database is current and retains the paid order, tender, audit, stock,
  movement, balance, and opening-count fixtures.

## Active Follow-up Checklist — Recipe Naming And Public Ingredient Labels

- [x] Merge the recipe's precise name and the component's display label. When
  a recipe is selected as a nested ingredient, use its recipe name as the
  displayed label and remove the separate manual component-name field.
- [x] Give each precise recipe variant a separately editable shared ingredient
  name. Multiple POS recipes may share a value such as «لاته»; keep the precise
  variant name for costing and reserve public-menu display for the pending
  curated-ingredient integration below.
- [ ] Add a curated ingredient summary to the public menu. Support a shared
  display key such as `espresso` for multiple recipe variants while keeping
  the selected variant and costing details in the Manager/POS logic.

## Active Completion Checklist — Menu-Option Recipe Configuration (Stage 15)

- [x] Complete backward-compatible storage and API handling for assigning a
  full reusable recipe to a product's public menu option. The migration is
  applied to local development; older costing configurations remain readable.
- [x] Simplify the Manager workflow to one panel where a manager selects a
  menu product, sees its active public options, and enters each option's full
  ingredient list.
- [x] Preserve unit labels, nested recipe selection, legacy costing rules,
  cost previews, and existing order-cost snapshots.
- [x] Make stock-item and existing-recipe selection searchable within each
  menu-option ingredient row.
- [x] Confirm recipe-name search narrows the picker in the authenticated POS
  browser without saving a recipe change.
- [x] Build contracts and pass API/POS typechecks; visually confirm the
  «لاته» product shows its three active menu options in the single panel.
- [ ] Run focused integration/regression verification for option recipe saves,
  costing previews, and simultaneous option selections before closing Stage 15.

## Active Completion Checklist — Customer-Facing Menu Item Notes (Stage 16)

- [x] Add one optional product explanation editable and removable by a Manager
  in the POS catalog. Keep it distinct from order-item preparation notes.
- [x] Persist the note and include it in the public-menu DTO without exposing it
  as an order-item note.
- [x] Show the note in the item detail popup beneath all option choices, or
  beneath the item details when there are no options; hide the note when empty.
- [x] Verify create, edit, clear, Manager authorization, and public DTO behavior.
- [x] Complete live browser E2E from POS catalog editing through the customer
  menu popup.

Verification: the focused API integration run passed 23/23 tests across Manager
catalog, public-menu, and POS-catalog reads. The POS catalog component passed
2/2 tests; the web menu utility suite passed 7/7; API, POS, and web typechecks
passed. Live browser verification saved, edited, displayed below the latte's
three option choices, then cleared the note through the POS and refreshed the
customer menu. Temporary local test text was cleared afterward.

## Active Completion Checklist — Inventory Stock And Purchase UX

- [x] Remove category entry from stock setup while preserving the stored value.
- [x] Replace piece-unit pack conversions with one optional count-per-package
  field beside the base-unit selector.
- [x] Add server-filtered purchase search, received-time/status filters, and
  cursor pagination to the Manager purchase history.
- [x] Run contracts build, API/POS typechecks, and `git diff --check`.
- [ ] Inspect the updated Manager panels in an authenticated browser session;
  the current browser session returned to sign-in during this pass.

## Active Completion Checklist — Inventory Count History

- [x] Add server-filtered stock-item search, kind/status filters, Tehran date
  range, and cursor pagination to inventory count history.

## Active Completion Checklist — Accounting Dashboard Refresh

- [x] Reorganize accounting into a vertical financial summary, compact filter
  controls, and a full-width payment history table. Preserve the existing
  report values, Tehran date semantics, payment-time behavior, sort controls,
  payment actions, and record identities.
- [x] Add today, yesterday, and last-seven-day presets, always-visible
  date/time filters, visible active-range feedback, metric cards, and status
  badges. Review the current data in both themes at desktop width.
- [x] Move discounts into the report details and add cards for card-to-card
  and cash totals from the existing filtered accounting response.
- [x] Move the filtered order count into the report details and remove its
  summary card.
- [x] Label the gross total «کل» and recorded settlements «تسویه شده».
- [x] Remove the custom-time option from the shift menu and add accessible
  previous/next-day controls beside both date fields.
- [x] Remove per-settlement ID text and strengthen the order, amount, and date
  typography in the payment-history table.
- [x] Add mutually exclusive filters for orders with at least two active
  settlements, discounted orders, and unpaid open orders created before the
  selected Tehran date range.
  Prior-day unpaid orders appear in a separate paginated list; the other two
  filters narrow settlement history.
- [ ] Align the remaining `manager-workspace.test.tsx` cases with the current
  section-based Manager navigation; several still expect the removed in-panel
  navigation.

Verification: contracts build, API/POS typechecks, and `git diff --check` pass.
Focused accounting UI checks pass for the summary, payment table typography,
exclusive filter behavior, separate prior-day unpaid list, and absence of
settlement IDs. The focused admin integration tests pass for multi-stage
settlement and discount filters: two active settlements appear, a one-settlement
order does not, and reversed settlements are excluded from the installment
count. Invalid filter values are rejected. The focused finance component test
covers the metric values, method totals, discount details, date presets, custom
clock bounds, and date stepping. The shift menu contains only all-hours,
first-shift, and second-shift options. The filter toggle was removed; date,
shift, and time controls, reset, and apply now appear immediately. Browser
review confirmed the
summary and table values update for today, yesterday, seven days, custom date
plus clock-time bounds, shift filtering, and reset. The full Manager component
suite has known pre-existing navigation failures because some tests mount the
section-based workspace without selecting a section and expect the prior
in-panel tabs. No
payment, order, or accounting data was changed.
- [x] Update the count-list contract, API documentation, and UI.
- [x] Run contracts build, API/POS typechecks, and `git diff --check`.
- [x] Inspect count history in an authenticated browser session.

Verified behavior: the Manager count panel displays creation times and filters
the count list by stock-item name and count type. The current local dataset has
four counts, so the first page was inspected; the next-page path was not
exercised against a second page.

## Active Completion Checklist — Physical Counts And Stock Opening Balance

- [x] Move opening quantity/value initialization into stock-item setup, with an
  auditable opening entry and one-time initialization for legacy untracked
  items.
- [x] Restrict the Manager count editor to physical counts and require one
  shared reason whenever any counted quantity differs from its recorded
  balance.
- [x] Update contracts, API documentation, and the inventory migration.
- [x] Run contracts build, API/POS typechecks, and `git diff --check`.
- [ ] Inspect stock setup and physical-count panels in the authenticated
  browser session without posting QA data; the open browser is signed out and
  does not expose an active Manager session.

Planning updated 14 October 2026 to reflect the approved opening-balance and
count-reason rules. Migration `20261014183000_stock_opening_physical_count_reason`
is applied to the local development database. Contracts and API/POS typechecks
pass. Browser verification remains pending because the available browser
session is signed out; no inventory records were created or posted.

## Active Completion Checklist — Inventory Movement History And Navigation

- [x] Show POS order numbers beside order-related inventory movements.
- [x] Add selectable movement search modes for stock-item name, POS order
  number, or change type, combined with a Tehran date range and cursor
  pagination.
- [x] Rename the Manager section to «انبار», move purchases first, and move
  gross profit to the final tab position.
- [x] Update contracts, API documentation, and the active stage notes.
- [x] Run contracts build, API/POS typechecks, and `git diff --check`.
- [ ] Inspect the movement table and tab order in an authenticated browser
  session; the available POS page is signed out.

Requirements recorded 14 October 2026. The code and documentation are updated;
contracts build, API/POS typechecks, and `git diff --check` pass. Browser
inspection remains pending because the available session is signed out.

Verified behavior: component identifiers may repeat across different recipes;
they must be unique within each recipe. Product costing option rules target a
component in the selected product recipe and can replace it with a specific
stock item or recipe. When multiple selected options affect the same component,
configure exact option-combination overrides; separate option rules targeting
that same key conflict. The public-menu response currently contains no recipe
or ingredient list, so the curated public ingredient summary is not implemented.

## Latest Implementation Notes

- 14 October: added a Manager-managed customer-facing product note separate
  from order-item preparation notes. The POS catalog supports writing,
  updating, and clearing it; the public menu exposes it only in the product
  detail popup, below option choices. Focused API, POS, web checks and live
  browser verification are recorded in Stage 16 above.

- 14 October: replaced the long ingredient source dropdowns in menu-option
  recipes with searchable, keyboard-operable pickers for active stock items and
  reusable recipes. Searching «لاته» narrows recipe choices; the selected
  source ID and unit guidance remain unchanged. POS typecheck and
  `git diff --check` pass.
- 14 October: recipe variants now carry both a precise `نام دستور تهیه` and
  a separately editable, reusable `شناسه‌ی ماده`. For example, «لاته ۵۰/۵۰»
  and «لاته ۲۰/۸۰» can each retain their own costing recipe while sharing
  «لاته» as the future menu label. The identifier is recipe-level; component
  rows still derive their displayed name from the linked stock item or nested
  recipe. Added API contract, audit snapshots, schema field, and a backfill
  migration. Public-menu work remains pending. API/POS typechecks and
  `git diff --check` pass. Applied
  `20261014143000_recipe_shared_ingredient_name` to the local development
  database after the user's approval. API readiness is healthy; the POS
  inventory panel loads without the schema error, and editing «لاته» shows
  «لاته» in both the precise recipe name and shared ingredient identifier.

- 14 October: recipe-component labels now come from the linked stock-item or
  nested-recipe name. Removed the manually editable component-name field from
  the POS editor and input contract; existing recipes display the linked
  source's current name. Local POS verification archived and replaced
  `QA archive reuse 2026-10-14` by the same name, then confirmed the archived
  opening-count movement remains visible with that name. The labeled QA stock
  records remain in the local development database; no reset was needed.

- 14 October: recipe component quantity inputs now show the selected stock
  item's base unit or nested recipe's output unit in the label and placeholder.
  New component quantities start blank so the unit hint is visible until an
  amount is entered. Existing recipe quantities remain unchanged while editing.

- 14 October: removed the recipe editor's visible output-quantity field. New
  recipes still use the required default of one output unit, while editing an
  existing recipe preserves its saved yield. Confirmed nested recipes remain
  database-linked and are recursively expanded when costing is calculated;
  no follow-up task is needed for recipe reuse. Component keys remain internal
  identifiers used by option-costing rules; the component name is its readable
  label. The user later authorized removal of all local inventory data, so the
  sample rows created in the browser walkthrough have been cleared.

- 14 October: completed the user-requested live local browser stock-to-paid-order
  walkthrough. Created `قهوه 100 عربیکا` with an explicit 1,000 g pack. Found
  that API checks and a database index incorrectly limited the café to one
  posted opening count. The user approved per-item opening initialization and
  the new local migration. Replaced the global limit with a unique opening
  movement per stock item and retained transactional protection against
  reinitializing tracked balances, including zero openings. Added count-item
  selection so unrelated items remain untouched. Applied
  `20261014093000_opening_inventory_per_item` to local `cafe_management`.
  Opening 2,000 g / 2,000,000 Toman, purchase +1,000 g / 1,200,000 Toman, and
  physical count 2,900 g / 3,093,333 Toman all posted through the UI. Configured
  sample Arabica espresso recipes at 18 g single and 36 g double; previews
  returned 19,200 and 38,400 Toman. Saved takeaway order #1 for one single and
  two doubles with the 100 percent Arabica option, totaling 715,000 Toman.
  Stock remained 2,900 g before settlement. The user performed the final
  payment click after browser approval review required a handoff. The paid
  order then closed, stock became 2,810 g / 2,997,333 Toman, and the filtered
  movement history showed exactly one -90 g / -96,000 Toman consumption
  entry and no pending consumption. All 76 focused API checks, 12 inventory
  UI checks, both typechecks, and the diff check pass at that time. The sample
  records and two espresso costing assignments were later cleared from the
  local database at the user's request.
  Prisma status confirms all 33 local development migrations are current.
  The optional multi-database migration rehearsal was blocked by the sandbox;
  that script creates additional databases outside the authorized test target,
  so it was not retried. The approved isolated database reset applied all 33
  migrations successfully.

- 14 October: completed inventory error-envelope and handling follow-up.
  Validation retains safe field details, stale-version errors include the
  current version when known, and inventory routes declare internal/dependency responses.
  PostgreSQL/Prisma errors map to safe conflict, range/business, dependency,
  or internal responses. Logs retain SQLSTATE, available schema identifiers,
  Prisma code, request/route context, and source locations without raw database
  messages, SQL, parameters, credentials, or failing rows. Blank supplier
  strings, out-of-range input quantities, inexact package multiplication, and
  receipt balance overflow are rejected before invalid writes. The POS shows
  Persian errors, field details, and a support reference; reads fail within
  their affected panel, retry buttons repeat reads only, draft data survives
  failed writes, and duplicate submissions are blocked while a write is
  pending. A rejected multi-line receipt rolls back every line. Failed costing
  reads block edits until a successful read, and stale
  read responses cannot replace a newer product's configuration. All 75 focused
  API checks pass against `cafe_management_test`, including the actual
  `PrismaClientUnknownRequestError` produced by a purchase constraint. The
  inventory UI passes 11 checks, API transport 4, and Manager workspace 13;
  API/POS typechecks pass. No new migration or development-data mutation was
  needed. The specific earlier failed purchase was not replayed against café
  data; its original payload and database cause were absent from the old logs.

- 13 October: clarified the archived-stock behavior. Archiving hides the item
  from active stock lists and preserves its database history; active stock names
  may be reused after archive. Archived display names are retained separately
  while internal unique names are reassigned. Filtered archived rows from the
  stock management list. Prisma schema validation and generation, POS
  and API typechecks, and `git diff --check` pass. Corrected the declared return
  type in the already-modified `test/verify-isolated-restore.ts` helper. Prisma
  migration diff generated the new-column SQL. With the user's approval, applied
  `20261013103000_reuse_archived_stock_names` to the local `cafe_management`
  database at `127.0.0.1:5433`; Prisma reports the database schema up to date.
  Browser access was unavailable during that pass; archive/name-reuse and
  historical display were verified in the local POS on 14 October. No tests
  were run for the migration change.

## Follow-up — Archived Stock Name Reuse

- [x] Hide archived stock items from the active stock management list.
- [x] Preserve archived names and history while freeing names for new active
  stock items.

Left:

- None. Local POS verification confirmed that archived stock is removed from the
  active list, a new item can reuse its name, and the archived opening-count
  movement remains visible under the archived name in movement history.

## Follow-up — Archived Recipe Name Reuse

- [x] Hide archived recipes from active recipe selectors and lists.
- [x] Preserve archived recipe names and history while allowing an active
  replacement to reuse the name.

Left:

- None. The additive migration is applied to the local development database;
  archived recipe DTOs continue to display their retained original names.
  API and POS typechecks pass.

## Follow-up — Recipe Component Entry

- [x] Remove the manual ingredient-identifier field from recipe component rows.
  The POS retains the internal component key used by option-costing rules.

Left:

- None. POS typecheck and `git diff --check` pass.

- 13 October: refined the gross-profit report layout after a focused
  Impeccable review. Date filters now lead in a full-width row, followed by
  the café totals and full-width product detail; totals use a compact paired
  grid on desktop and two columns on narrow screens. Desktop and 390 px
  browser views were checked. The layout detector, POS typecheck, and diff
  check pass.

- 13 October: refined the physical-count form after a focused Impeccable
  layout review. Each stock item now keeps its name, quantity, and value
  together in one desktop row; the fields stack clearly on a narrow screen.
  The form no longer has a redundant inset frame. Desktop and 390 px browser
  views were inspected; the layout detector, POS typecheck, and diff check pass.

- 13 October: ran an Impeccable critique of the Manager inventory and
  gross-profit UI (22/40 baseline) and applied its targeted `clarify`,
  `harden`, `distill`, `layout`, `adapt`, and `polish` follow-up. Purchase
  creation now names the draft state and distinguishes final receipt posting;
  purchase and count posting show quantity/value and reconciliation summaries
  before confirmation. Recipe option rules select a named base component in
  place of recalling its internal key. The report gives the product table full
  width and explains narrow-screen scrolling. Inventory navigation announces
  its active section, and confirmation dialogs manage focus and keyboard
  dismissal. The focused inventory component suite passes 7/7, the POS
  typecheck passes, and desktop and narrow-screen browser inspection confirms
  the revised report and purchase form layout.

- 13 October: ran the isolated custom-format backup and clean restore rehearsal
  to completion against `cafe_management_test`. The backup validated, restore
  succeeded, all 31 migrations were current, and paid-order, tender, audit, and
  inventory fixtures were preserved. Stage 14 is complete.

- 13 October: ran `pnpm --filter @cafe/api test` to completion against the
  isolated database. Its authorized reset applied all 31 migrations and every
  isolated API integration, route, and benchmark test passed. Refreshed the
  inventory benchmark record with the current run's purchase posting, pending
  retry, count, and report p50/p95 samples. The backup/restore rehearsal remains
  the only open Stage 14 gate.

- 13 October: completed the remaining Stage 14 API, POS-component, and
  authenticated browser coverage except the clean backup/restore rehearsal.
  Inventory integration passes 17/17, the full POS suite 101/101, and API/POS
  typechecks pass. Added exact fractional half-up valuation, multi-item count
  eligibility and adjustment movements, corrected-tender neutrality,
  reconciled-stock restoration after settlement reversal, missing-cost
  reporting, all Manager-only inventory read/write routes, response DTO schema
  checks, P2 editing/history/validation cases, and four dedicated inventory
  workspace component tests. Browser checks verified purchase-return entry,
  option-adjusted costing preview, physical-count values and history,
  item-filtered movement history, and report date validation without mutating
  café data. The 30-to-31 migration upgrade preserved existing data, and
  `prisma migrate status` reports all 31 checked-in migrations current.
  Automatic review rejected the guarded custom-format backup/restore command
  due to concern about additional database targets; no restore command ran.

- 13 October: completed the representative Stage 14 browser walkthrough in the
  local POS. An over-return validation response no longer triggers reload or
  leaves a stale Manager-wide connection error; the purchase panel retains the
  entered values, and a return at the exact received quantity succeeds. Created
  and fully settled one local Espresso Single takeaway order; the same-day
  gross-profit report showed the expected sale, complete costing, and no
  pending consumption. Its estimated inventory-consumption total differs from
  recognized COGS by 1 Toman; the report labels this value as estimated and the
  discrepancy remains under review. User-confirmed coverage for concurrency,
  transaction rollback, and report-date/inventory-period boundaries is
  complete. At that time, fractional valuation and the migration/restore
  rehearsal were still open; fractional valuation and the upgrade are now
  complete, while backup/restore remains open.

- 13 October: authorized local development migrations in `AGENTS.md`, backed
  up `cafe_management`, and applied `20261012110000_inventory_costing` with
  `prisma migrate deploy`. The authenticated POS inventory workspace and
  gross-profit report now load successfully; broader browser acceptance and
  the migration/restore rehearsal remain open.

- 12 October: completed inventory Stage 12. Added Manager stock, purchase,
  recipe, costing, preview, count, movement, and pending-consumption APIs;
  order snapshots and whole-order payment inventory recognition; shortage
  retry, count reconciliation, and exactly-once reversal/deletion restoration.
  Contracts build and API typecheck pass; inventory integration passes 4/4 and
  the existing orders integration passes 41/41 against the authorized isolated
  PostgreSQL test database. Started Stage 13.

- 12 October: completed inventory Stage 13. Added the Manager inventory
  workspace for stock, purchases, recipes and costing, counts, reconciliation,
  movement history, pending consumption, and Tehran-date gross-profit reports.
  Added discount allocation and reversal restatement coverage. Contracts and
  API/POS typechecks pass; the POS suite passes 96/96 tests, inventory passes
  6/6, and orders passes 41/41. Stage 14 browser and migration/restore checks
  remain open. Inventory route timings are recorded in
  `docs/performance/inventory-costing-response-times.md`.

- 7 October: completed Stage 10.20–10.22. Local API/report benchmarks and
  live public menu/image timings, with their methods, workloads, p50/p95
  results, and limits, are recorded in
  [the Stage 10 response-time benchmark record](performance/stage-10-response-times.md).
  The repeatable isolated benchmark is
  `apps/api/test/performance/stage10-benchmark.test.ts`; it passed (1 file / 1
  benchmark test).

- 7 October: completed Stage 10.15–10.19. The authorized `cafe_management_test`
  schema was reset and all 30 checked-in migrations applied. A custom-format
  backup of that isolated database passed `pg_restore --list`; the guarded
  restore rehearsal restored a synthetic paid order, settlement, tender, and
  audit record, then confirmed `prisma migrate deploy` found no pending
  migrations. Session review confirmed HttpOnly, SameSite=Strict, production
  Secure cookies, 15-minute access tokens, hashed rotating refresh tokens,
  server-side Staff/Manager checks, and SameSite plus disabled CORS as the CSRF
  defense. Request-boundary review confirmed schema and body limits, one-file
  5 MiB image uploads with signature checks, 32-character production secrets,
  OTP throttling, cookie log redaction, and generic error logging. Added a
  bounded login-failure throttle of five attempts per normalized username in
  15 minutes. It is process-local, matching the current single API process.
  The full-workspace `pnpm audit` initially reported 3 critical, 25 high, and
  9 moderate advisories. Patched compatible packages and added overrides for
  `@fastify/static` 10.1.2 and `deepmerge-ts` 8.0.0; the final scan reports zero
  advisories across 465 dependencies. API, POS, and web typechecks pass. Focused
  auth tests pass 8/8, image tests 3/3, and OpenAPI tests 2/2.
- 7 October: completed Stage 10.14 public-response safety coverage. The public
  menu tests assert its exact catalog DTO and exclude internal pricing,
  preparation, ordering, and archive fields. Anonymous table-context,
  customer-authentication, OTP, and waiter-call responses assert their allowed
  fields and exclude QR tokens, table and waiter-call IDs, customer IDs, names,
  and phone numbers. Public-menu integration passes 4/4 tests and waiter-call
  integration passes 8/8 tests.
- 7 October: completed Stage 10.13 concurrency coverage. A stale order edit
  after a table transfer returns `STALE_VERSION` without changing the item;
  simultaneous edits using one order version commit only one mutation, return
  `STALE_VERSION` for the loser, and retain one version increment and audit
  entry. Existing concurrent-settlement coverage also confirms only one
  settlement commits. The orders integration suite passes 41/41 tests.
- 7 October: completed Stage 10.12 idempotency coverage. Order creation,
  settlement recording, settlement correction, and waiter-call deduplication
  retries are covered. Same-key replays preserve the original result without
  duplicating orders, settlements, tenders, allocations, reversals, audit
  entries, or idempotency records; changed payloads return
  `IDEMPOTENCY_CONFLICT`. Settlement-correction replays now return the
  documented `Idempotency-Replayed: true` header. Orders integration passes
  40/40 tests, waiter-call integration passes 8/8, and API typecheck passes.
- 7 October: moved Stage 10.11 authorization coverage to
  `docs/planning/deferred-project-features.md`. Detailed Staff/Manager access
  boundaries are not required for the current café workflow; retain the task
  for the general POS project-completeness pass.
- 6 October: completed Stage 10.10 settlement and reporting integration
  coverage against the isolated PostgreSQL test database. After applying all
  migrations with the authorized test database reset, the orders integration
  suite passes 39/39 and the admin/reporting suite passes 15/15. Coverage
  verifies item- and amount-based allocation, payment corrections that record
  the prior settlement as reversed, rejection of the retired direct reversal
  route without financial side effects, fixed daily report totals for mixed
  tenders/discounts/deleted orders, Tehran date and shift boundaries, and
  cross-day reversal reporting.

- 6 October: completed Stage 10.9 core PostgreSQL integration coverage. Order
  create/edit/delete and payment scenarios pass, including a forced audit-write
  failure after settlement persistence begins; database assertions verify the
  settlement, tenders, allocations, order closure, table release, audit row,
  and idempotency record roll back together. The orders integration file passes
  39/39 tests; the full API suite passes 17 files / 115 tests.

- 6 October: completed Stage 10.6–10.8. The generated OpenAPI audit checks
  every API operation for success/request/path/error schemas; the settlement
  correction body schema was added and shared structured errors are documented.
  Added pure pricing, catalog discount, quantity-allocation, payment-status,
  and order DTO validation coverage. The full API package suite passes all
  17 files / 114 tests, and API typecheck passes. Later Stage 10 gates remain
  open.

- 6 October: closed Stage 10.1–10.5. The nine POS suite failures came from
  assertions using Persian labels that had changed in the current UI copy. The
  four focused test files pass 29/29 tests; the complete POS package suite
  passes all 19 files / 95 tests.

- 6 October: split the remaining Stage 10 backend and end-to-end gate into
  independently verifiable checklist items. The known POS suite failures are
  listed separately from API, migration, security, performance, and browser
  E2E work so each result can be closed and recorded on its own.

- 6 October: completed Stage 10 P4.2 and P4.3 behavioral coverage. The API
  integration suite passes all 16 files / 107 tests, including promotional
  membership add/remove with public-menu output and catalog/item/order discount
  rounding through settlement. POS focused coverage passes 28 tests for picker
  membership saves/removals, rounded draft totals, both save-and-print actions,
  print-frame completion, and ticket acknowledgement. Contract rounding tests
  pass 11 tests. POS typecheck passes. The full POS package suite still has 9
  failures: 4 Manager workspace, 1 POS session-boundary, 3 recovery-state, and
  1 settlement test. The wider Stage 10 gate remains open.

- 6 October: resolved the Stage 6 limited public-menu pilot follow-up.

- 6 October: Manager audit entries now include associated order references and
  settlement-correction links, and the audit filter can find all order and
  settlement events by order UUID. Browser and API acceptance remains pending
  under Stage 10.

- 6 October: replaced user-facing “POS” terminology in the POS catalog and
  Manager controls with «صندوق», including the application name metadata.

- 6 October: new-order entry now offers separate confirmation actions to save
  the order and print either a bar ticket or a customer receipt. Editing an
  existing order keeps its separate print actions and no longer shows the
  combined save-and-print bar-ticket action. Stage 10 browser and printer
  acceptance remains open.

- 6 October: completed a Persian copy-editing pass across the shared POS and
  Manager workspace, including order entry, catalog, payments, accounting,
  audit, settings, recovery, login, and printed receipts. Standardized wording
  and clarified action outcomes and error guidance. No workflow behavior
  changed; Stage 10 browser, café-device, and printer acceptance remains open.

- 5 October: deployed all committed application updates through `978da8b`
  as release `pos-20261005-978da8b`. The additive promotional-membership
  schema migration is applied; migration status reports all 30 migrations
  current. No category seed ran and no developer-local uploaded images or
  category records were transferred. The VPS image-storage directory remains
  intact. Public `/menu`, `/pos`, `/pos/release`, a committed menu image, and
  the POS font returned HTTP 200; API readiness is connected and all three
  services are active with `NRestarts=0`. POS device/printer acceptance and
  the remaining Stage 10 checks stay open. The release exposed a missing
  migration-before-activation check; the incident and new schema gate are
  recorded in `docs/planning/production-gates.md`.

- 5 October: the public-menu `افزودنی` category now uses two columns, including
  narrow mobile layouts. Items with an uploaded image sort first and span the
  full category width; items without an uploaded image have no artwork
  placeholder. Uploaded product images now load through a same-origin web
  proxy to the API image route. Reloaded the attached browser and confirmed the
  uploaded add-on photo renders in its full-width card; café-device acceptance
  remains open.

- 5 October: discounted final amounts now round to the nearest 1,000 Toman
  (halfway values round up); the public menu retains compact prices in
  thousands of Toman. POS previews include catalog offers. Added the combined
  order-save and bar-ticket action; ticket acknowledgment no longer depends on
  `afterprint`. Stage 10 browser, device, printer, and behavioral verification
  remains open.

- 5 October: documented that developer-local POS image uploads are café runtime
  data and must stay out of VPS release archives and transfers. Releases must
  preserve the VPS image directory; static, committed menu images remain part
  of the application artifact when needed.

- 5 October: approved promotional categories as a Stage 10 catalog increment.
  A product keeps one canonical source category and can be listed in
  promotional categories by membership. Schema, API, contracts, UI, and
  migration are implemented; generated Prisma, contracts build, API typecheck,
  POS typecheck, and diff check pass. Local migration deployment resolved the
  POS Manager catalog load failure; the database is up to date and the catalog
  loads in the browser. Membership API/public-menu behavior, the promotional
  category action flow, and behavioral tests remain open.

- 5 October: fixed promotional-category creation feedback in the catalog.
  The form now resets safely after the async save, selects the newly created
  category, and explains how source and promotional types differ. POS
  typecheck passes. The
  existing `ویژه و جدید` category is still a source category; preserving its
  products while reclassifying it requires choosing their canonical source
  records, so that data change remains unresolved.

- 5 October: improved the promotional product picker with guarded dismissal,
  Escape and focus handling, initial search focus, searchable/collapsible source
  groups with counts, and explicit product-eligibility guidance. In an isolated
  Manager browser, checked focus wrapping/restoration, search filtering, and
  the unsaved-change warning. No membership changes were saved.

- 4 October: deployed POS/API release `pos-20261004-55f9fe5` from commit
  `55f9fe5`. Both 3 October migrations are applied; all 29 migrations are up
  to date. API readiness, public `/menu`, `/pos`, `/pos/api/v1/health/ready`,
  and `/pos/release` returned HTTP 200; all three services are active with
  `NRestarts=0`. Browser, café-device, printer, and full pilot acceptance stays
  open in Stage 10.
- 4 October: POS and thermal print typography now uses Manrope for ASCII digit
  glyphs only, with Estedad retained for Persian glyphs and RTL unchanged.
  Stage 10 browser and printer acceptance remains open.
- 4 October: table-order payment status now uses the takeaway panel's blue badge
  styling at the left of the occupied-panel header; elapsed time remains below
  the table title. Stage 10 browser and café-device acceptance remains open.
- 4 October: the occupied-order panel no longer has a 42px top margin, so its
  border aligns with the table grid when a table order is selected. Stage 10
  browser and café-device acceptance remains open.
- 4 October: thermal-ticket option text now uses Estedad Medium (500) for
  stronger readability on the café printer. Physical printer acceptance stays
  open in Stage 10.
- 4 October: customer receipts now emphasize both the `مجموع` label and total,
  show `تومان` once, use a padded Persian date/time, and add vertical space to
  item rows. Printer acceptance remains open in Stage 10.
- 4 October: the saved takeaway order's unpaid badge now shares the close
  button's header row and sits on the panel's left side. Stage 10 acceptance
  remains open.
- 4 October: moved Manager audit history out of the accounting tab into a
  dedicated audit tab; payment history and the accounting summary remain in
  the accounting tab. Stage 10 browser acceptance remains open.
- 4 October: customer receipts use the `RUN Cafe` Playfair Display Bold wordmark
  and show each item name/quantity beside its immutable base-price snapshot;
  options remain listed below. The receipt total remains authoritative and
  unchanged. The bar ticket is unchanged; printer acceptance remains in Stage 10.
- 4 October: hardened the Manager payments/deletions panel at narrow usable
  widths. Its grid now collapses based on card fit, and the retained-history /
  report-exclusion consequence is presented as a concise callout. Accounting
  summary stickiness now turns off when the grid stacks. Visually checked in
  the attached browser at 744×512; Stage 10 acceptance remains open.
- 4 October: the POS catalog product editor can create a product-specific
  option group and its first priced option while saving the product. It can
  also update shared option base prices independently from product overrides,
  and clear a product override to use the shared base price.
  Base price inputs use separate accessible labels and enforce the database
  integer range. The flow resumes from created group/option IDs after a partial
  failure. Browser and café-device acceptance remains in Stage 10.
- 4 October: traced “خامه” on “وایت چاکلت” to an explicit product override of
  0 masking its 80,000 base price. Set the product price to 80,000 and verified
  a refreshed public-menu dialog and an isolated POS draft both calculate
  375,000 (295,000 + 80,000). No order was submitted; café-device acceptance
  remains in the Stage 10 checklist.
- 3 October: the catalog product-options editor now disables limits for
  excluded groups and price overrides for unchecked options. It reports
  invalid minimum/maximum pairs and minimum counts above the allowed options;
- 3 October: product image alt text now follows the product name. Its migration
  and browser/device acceptance are pending above.
- 2 October: integrated POS TODO items #2–6 and #8–13 are complete in code and
  locally verified. TODO items #1 and #7 were excluded; see `docs/todo-final-test.md`.

## Last Recorded Local Verification

On 2 October 2026, the integrated pass recorded the isolated API suite at
16 files / 102 tests, the POS suite at 18 files / 87 tests, contracts build,
API/POS typechecks, POS production build, and attached-browser verification at
469×343, 390×844, and desktop sizes. These checks predate the 3 October changes;
they do not verify the pending migrations, current uncommitted tree, printer,
or full Stage 10 exit gate.

## Public QR menu uploaded-image reliability — 31 October 2026

- Phase 1 read-only VPS audit completed. The active image directory contains 32
  files / 5.49 MiB; median is 178,131 bytes, P95 is 210,030 bytes, and the
  maximum is 222,548 bytes. No file exceeds 250 KiB. All 20 largest are
  1254×1254 WebP. No production image was modified.
- Confirmed the API returns one-year immutable cache headers while the deployed
  Next.js proxy returns `no-store`. The proxy's eight-second fetch signal also
  remains active for streamed body reads. One direct API sample took 9.58 s;
  this makes slow responses a plausible contributor but does not establish the
  root cause. Nginx uses its general route to Next.js with default buffering
  and timeouts; bounded logs showed no image-specific errors.
- Phases 2–4 implemented locally on `fix/public-menu-uploaded-image-loading`:
  the proxy now validates keys and image MIME type, handles upstream errors and
  header/body stalls, streams with backpressure, checks declared body length,
  forwards safe metadata, and applies immutable caching only to valid image
  responses. Product images show category artwork while loading; visible images
  use bounded retries and stall recovery, then fall back Manager image → bundled
  image → decorative category artwork. Offscreen images remain lazy and have no
  stall timer until near the viewport. State resets on product/source changes.
- Verification: web suite 4 files / 24 tests, web typecheck, production build,
  focused proxy/state ESLint, and `git diff --check` pass. Component ESLint still
  reports existing errors outside this change; the project instruction is to
  ignore pnpm lint errors. A local end-to-end HTTP check returned HTTP 200 for
  `/menu` with 61 image placeholders and 61 lazy images. The same-origin proxy's
  local image SHA-256 exactly matched the source file and Fastify response.
  No browser surface was available for screenshot-level inspection.
- Released to production on 31 October 2026 as `menu-20261031-ed0c544`
  (build `RaRdU35vDOa0g1-puZpab`, commit `ed0c544`). The web-only systemd
  release is recorded in the VPS manifest. Live API, local menu, and public menu
  probes returned 200; direct API, local proxy, and public proxy image bytes
  matched the stored upload SHA-256. `cafe-web.service` remained active with
  zero restarts; all 32 uploaded images and the representative file hash are
  unchanged. Rollback archive:
  `/opt/cafe-menu-release-backups/menu-before-menu-20261031-ed0c544.tar.gz`.
  No API, database, Nginx, or uploaded-image changes were made. Optional future
  upload resizing/compression can target about 840–900 px square; the measured
  current sizes do not justify changing existing images.
- Follow-up completed and released on 31 October as
  `menu-20261031-eager-images-c901fdf` (build `Ts6XW6-fpJXjfc5ZArS3Q`, commit
  `c901fdf`). Inspection found bundled `/items_pictures` assets used `max-age=0`;
  they now cache for one day with stale-while-revalidate. Manager UUID images
  retain one-year immutable caching. All product images start eagerly, and the
  opening skeleton remains until each image succeeds or reaches the bounded
  Manager → bundled → decorative fallback. Hydration checks already-completed
  images so a pre-hydration load cannot leave the screen stuck; duplicate error
  events do not consume extra retries. Web tests passed 7 files / 30 tests;
  typecheck, production build, focused helper/config lint, and `git diff --check`
  passed. Local production-mode smoke returned `/menu` 200 with eager images,
  zero lazy images, the opening gate, and the bundled cache header. VPS API
  readiness, local/public menu routes, and both image URLs returned 200. Public
  HTML had 79 eager image tags and zero lazy tags. API, proxy, and public
  Manager-image SHA-256 matched the stored image; all 32 uploads remain
  unchanged. Web service is active with zero restart failures. Rollback archive:
  `/opt/cafe-menu-release-backups/menu-before-menu-20261031-eager-images-c901fdf.tar.gz`
  (SHA-256 `fb3243c45066d22d24ccc1a196b0ada1e6153c9cbb6f3bd13d3102da4bcf5cc0`).
  No API, database, Nginx, or uploaded-image changes were made.

## Production rollout — canonical public product media (25 November 2026)

- [x] Read the origin-readiness runbook and inspect the phase-one Nginx
  templates before changing routes. Preserve its trusted client-IP forwarding,
  QR correlation, cache protection, and ACME configuration.
- [x] Audit `/items_pictures/*`, legacy `/items/*`, the web and API image
  routes, the POS image route, image URL environment configuration, and the
  tracked menu/POS source. `apps/menu-svelte` currently has generated/ignored
  build output but no tracked source or `PLAN.md` to update.
- [x] Finish the shared `/media/products/*` URL generation, content-hashed
  bundled assets, public upload validation, analytics classification,
  compatibility coverage, and Nginx static/API routing.
- [x] Run focused API, web, POS, contracts, and analytics tests and build the
  API, web, and POS applications. Local HTTP checks served the same bundled
  image from both web and POS origins. The sample uploaded key in the local
  catalog has no local file and correctly returned 404/no-store; isolated API
  tests cover valid uploads and replacement.
- [ ] Verify actual browser rendering of public menu and authenticated POS
  images, including fallback. Production-origin GET/HEAD transport and cache
  checks pass; visual verification remains open.
- [x] Deploy the phase-two artifacts and Nginx locations in release
  `cafe-20261125-0737cb8`, then repeat the direct-origin header matrix. Bundled
  and uploaded images pass GET/HEAD with one 30-day immutable cache header;
  missing/malformed images return 404/no-store; the legacy image URL and
  fingerprinted static assets remain cacheable. Menu, POS, auth, QR, and ACME
  paths retain their expected no-store behavior.
- [ ] Verify actual browser rendering of public menu and authenticated POS
  images, including fallback. Browser visual verification remains open.
- Left: production origin activation and matrix are complete. ArvanCloud
  proxying, DNS, and edge certificate state remain unchanged.
- Lazy loading follow-up is implemented locally: product images again use
  browser lazy loading for both Manager uploads and bundled menu assets. Removed
  the all-images opening gate so offscreen images do not block menu access;
  per-image retry and fallback behavior remains. Focused component test, web
  typecheck, and production build pass. Released on 31 October 2026 as
  `menu-20261031-lazy-images-affc9d6` from `main` commit `d38b000` (build
  `3PyFUgGa2O1Vt43timU-j`). Local production-mode and public `/menu` probes
  returned 200 with 79 lazy images, zero eager images, and no all-images gate.
  The public-menu API and web proxy returned 200 with 16 categories and 147
  products. Direct and public Manager-upload image SHA-256 values matched; a
  bundled image returned 200 with one-day cache headers. `cafe-web.service` is
  active with zero restarts; the 32 VPS uploads remain in place. Rollback
  archive: `/opt/cafe-menu-release-backups/menu-before-menu-20261031-lazy-images-affc9d6.tar.gz`
  (SHA-256 `c08acc6bbe9a37a034d095c7eaf248294410d5a52083c02f8d7584433debf7a7`).
# Unpaid orders and staff consumption — 3 November 2026

- [x] Style “حذف سفارش” as an outlined danger button and place it beside
  “تسویه نشده” in one row.
- [x] In the staff account, place the menu button at the left and its title at
  the right; show staff orders beside the product form on wide screens and stack
  them on narrow screens.

- [x] Add an optional name for the person who initiated each staff order and
  show it on the entry; keep the signed-in user as the audit actor.
- [x] Allow staff discounts to use either a fixed Toman amount or a percentage.
- [x] Record the requested scope: set-aside unpaid orders release their tables;
  staff consumption is a benefit or expense, not a cash, card, or transfer receipt.
- [x] Implement the staff-visible unpaid list, optional customer name, safe
  table release, and later settlement. Focused API and POS component tests pass.
- [x] Implement staff-consumption entries, staff discounts, Manager-only removal,
  non-tender accounting, and inventory recognition and restoration. Focused
  API, inventory, and POS component tests pass.
- [x] Add accounting details for payments in the selected window against orders
  created on earlier Tehran days. The focused accounting integration test passes.
- [x] Complete the interface review follow-up: add a quantity-and-price review
  for staff drafts; clarify the optional initiator name; replace customer-name,
  discount, and staff-removal browser dialogs with in-page forms; add loading/
  retry states; distinguish deferred/staff navigation icons; manage drawer
  focus and keyboard dismissal; enlarge workspace menu touch targets; and
  respect reduced-motion preferences.
- [x] POS TypeScript check and optimized production build pass after the
  interface follow-up; generated `next-env.d.ts` build-only changes were
  discarded.
- [x] Finish the coordinated production build and local release artifact checks.
  The full isolated API suite passes 267 tests, POS passes 250, and contracts
  pass 28. API/POS/contracts typechecks and production builds pass. All 53
  checkout migrations apply to the local development and isolated test
  databases. Responsive browser checks covered real analytics, pricing
  experiments, simulations, and CSV export. Production migration and release
  activation are tracked below.
- [x] Restore local POS-to-API connectivity after the API dev watcher started
  without `DATABASE_URL` and left port 3001 closed. Built contracts and
  regenerated the Prisma client, then started the API against the validated
  local development database. Readiness reports the database connected;
  unauthenticated `/auth/me` returns 401 and empty login validation returns
  400 through both the API and POS proxy, confirming the routes are reachable.
  The local API remains running; no production service was touched.
## Active Follow-up — Cashier role and local account (18 November 2026)

- [x] Add a Cashier role inheriting Manager routes and POS panels, while keeping
  Developer-only analysis views unavailable. The recipe editor hides cost
  previews and the API rejects Cashier cost-preview requests.
- [x] Provision the local account `cashier-884839`; local development migration,
  role regression coverage, and full API/POS suites pass.
- [x] Hide the accounting total-sales report from Cashier and deny direct API
  access. Gross-margin, sales-channel, and sales-analytics reports remain
  Developer-only.
- [x] Keep the Finance payment-history section and receipt actions available
  to Cashier while hiding only the accounting report card.

## Release checkpoint — POS packaging and cashier updates (18 November 2026)

- [x] Committed each changed source file separately and pushed `main` to
  `origin/main`. Runtime implementation is commit
  `4666e3119518480f7b392ce75194dbe8bbbc2268`; test expectation fixes were also
  committed individually. The final pushed `main` head is
  `4bfdc441ffdf3edca8febf8cc0d0ed0a93c975b6`.
- [x] Node 24 contracts build, Prisma client generation, API build, and POS
  production build pass. The full API suite passes, POS passes 261/261 across
  35 files, and contracts pass 32/32 across 10 files. POS build ID is
  `cafe-20261118-4666e31`; the artifact includes the Debian Prisma engine.
- [x] Deploy and activate `cafe-20261118-4666e31` on the VPS. All 59 Prisma
  migrations are current, including all three additive release migrations.
  API readiness reports PostgreSQL connected. API, POS, and web services are
  active with zero restarts. Public `/pos/release` reports the
  new ID with `Cache-Control: no-store, max-age=0`; public `/pos` and `/menu`
  return HTTP 200.
- [x] Record the release in `/opt/cafe-menu/release-manifest.json`. The
  release artifact SHA-256 is
  `8e4796db052e1dbcf4b3b86ff137c90fb0eaf3a6e36e0a7ce18244ccce293795`.
  Verified pre-release PostgreSQL backup:
  `/opt/cafe-menu-release-backups/cafe-db-before-cafe-20261118-4666e31.dump`
  (SHA-256 `b8816948df3c55573bf30954ca15ce28342ae35eb39a5225ab14856377dde000`).
  Verified rollback archive:
  `/opt/cafe-menu-release-backups/rollback-before-cafe-20261118-4666e31.tar.gz`
  (SHA-256 `03f74c06c98217c2a6f128b2877a0bd324b48d308ea4d8b17dee105d4c8d8ea2`).
  The superseded backup pair was removed only after both replacements validated.
- [x] Preserve VPS uploaded product images: storage remains at 32 files /
  5,759,237 bytes. No developer image uploads or environment files were
  transferred.
- Left: verify the cashier and packaging workflows on the café POS computer,
  including the real browser, touch interaction, and receipt printer. This
  hardware and UX acceptance is separate from the code, build, and production
  health checks recorded above.

## Phase 3 — VPS activation — 19 November 2026

- [x] Upload `cafe-20261119-7d01337` and verify the uploaded artifact SHA-256
  `7bbeb7f52af41a9c10b433db2c8f86c7d17890421f6c2dd29f962afb95b5e86a`,
  prepared manifest, 377 payload files, Debian Prisma engine, and POS
  `BUILD_ID`. All 377 deployed files match the manifest hashes. Runtime commit:
  `7d01337ff5236a80fd9fb505ae9f04af6da3016d`.
- [x] Before migration, validate a fresh PostgreSQL 17.11 custom-format dump
  (424 `pg_restore --list` entries; SHA-256
  `48d7f3c01e61498f1677a348cb8ef8f75a1ee00a4a462988aeb5e6b4990a9353`) and
  same-disk coordinated runtime rollback archive (SHA-256
  `044d1498a4c93de5cb54861bed3d8191b4288bfdf2a622e05c29c807b0c6620b`).
  The rollback archive was extracted to a protected verification directory and
  matched the previous runtime byte-for-byte.
- [x] Apply the one reviewed migration,
  `20261119120000_restore_order_packaging_assignments`, using staged Prisma.
  Production now has 62 migrations applied with no unfinished migration. The
  pre-existing checksum exception for
  `20260918143000_add_pos_only_packing_products` was rechecked: the deployed
  and staged SQL files both hash to
  `a78fe2a2b3e9ec093899645d152b3565fce9eeb2721e23d49d199c03215cce28`; staged
  Prisma reported only the reviewed pending migration.
- [x] Recover the eight legacy packaging assignments from the verified
  18 November dump into the root-private input
  `/opt/cafe-menu-release-backups/assignment-recovery-cafe-20261119-7d01337.json`
  (SHA-256
  `aaa2b491da9ceb1a034226abe1d9dace0a67126ef8d11291fd36e480208cfec5`).
  Insert and verify all eight exact rows in one transaction. Their same-order
  links remain valid, no assigned product is over-counted, and the one audited
  legacy packaging-quantity mismatch remains unchanged. The 16 existing
  `PACKING` products are active and available at 20,000 Toman, remain nonpublic,
  and are not archived.
- [x] Activate API and POS from the artifact. API and POS are active with zero
  restarts; web and Nginx remain active and were not restarted. Direct and
  public API readiness, public-menu proxy, `/menu`, `/pos`, and `/pos/release`
  checks pass. The menu API returns 16 categories and 144 products; server HTML
  contains 144 product-card nodes. Both release endpoints report
  `cafe-20261119-7d01337` with `Cache-Control: no-store, max-age=0`.
  Unauthenticated direct and POS-proxied order routes return 401.
- [x] Record the activation window: API and POS stopped at `12:58:13Z`; the
  API process started at `12:59:48Z` and POS at `13:00:20Z`. Their stop-to-start
  intervals were 95 and 127 seconds. Both are now active with exit status 0.
- [x] Do not reset or replay orders. The activation snapshot had four open
  unpaid orders; a later read-only snapshot counted six open orders as café
  activity continued. The VPS image directory was excluded from the artifact
  and untouched by the copy operations; after activation it contains 32 files
  / 5,759,237 bytes, with aggregate SHA-256
  `095ef326e10251e3b8f228b7d1f9dd5c20ec765dae5a40e330a2d8ebc6d8366c`. No
  developer-local image or environment data was transferred.
- Left: verify Cashier, account, packaging, inventory, and order-edit workflows
  in an authenticated café POS browser, then confirm touch behavior and receipt
  printer output. API route guards and public health checks do not replace this
  device acceptance.

## Inventory stock alerts follow-up — 19 November 2026

- [x] Move the stock warning list from the overview dashboard into the
  “اقلام موجودی” card, retaining the warning statuses and pending-consumption
  history link. The overview keeps its summary metrics and recent movement
  list. Automated checks were not run for this UI-only change.

## Gross-profit view refinement — 19 November 2026

- [x] Remove the separate top-five product-profit comparison; the existing
  sold-products table remains the product-level view.
- Automated checks were not run for this UI-only change.

## Gross-profit category breakdown removal — 19 November 2026

- [x] Remove the current-menu-category profit widget and its POS-only category
  aggregation. The gross-profit API does not return category aggregates; its
  shared consumption query now omits product/category details for this report
  while preserving those details for sales analytics and pricing experiments.
- Automated checks were not run for this UI/API query change.

## Takeaway order panel action layout — 19 November 2026

- [x] Constrain wide action buttons within the takeaway panel and remove the
  empty action-grid cell by stacking unpaid and delete controls beside the
  discount action. Automated checks were not run.

## POS selection color alignment — 19 November 2026

- [x] Use the existing espresso/amber accent for generic selected states in
  light theme, including category navigation and packaging assignments. Keep
  green for semantic success and occupied-table status. Visually checked at
  the supplied mobile-sized viewport; automated tests were not run.
