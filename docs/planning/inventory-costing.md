# Inventory Costing And Gross Profit

## Status And Authority

**Status:** approved for implementation on 12 October 2026. This is the detailed
feature scope for the inventory-costing phase. Product boundaries remain in
`scope.md`; backend acceptance and sequence remain in `backend-backlog.md`;
current progress remains in `../current-left.md`.

## Approved increment — independent ingredient tracking, 27 November 2026

This increment supersedes the earlier whole-order stock deduction and
mandatory opening-balance-at-item-creation rules below. It keeps the existing
recipe, purchase, valuation, order snapshot, payment, and report records and
adds independent physical tracking boundaries for stock items.

- Defining a stock item never initializes its balance. `trackingStartedAt` is
  set only by a posted opening count; null means unknown stock and a posted
  zero count is a verified zero. Recipes, reference purchase prices, and
  theoretical costing remain available before a count.
- `CafeSettings.inventoryActivatedAt` remains the permanent master switch and
  global cutoff. Each stock item has its own opening-count boundary. Orders
  before the current tracking epoch are never retried or backfilled. Existing
  consumptions without component evidence are retained as legacy records and
  are excluded from automated retry; no historical components or movements
  are synthesized.
- Fully paid orders create one component per order item and stock item, with
  required, deducted, and outstanding quantities, the saved costing component,
  payment recognition time, epoch, state, and count reconciliation. One
  untracked or short component never blocks other components. A component's
  uniqueness includes the order item as well as the consumption and stock
  item, allowing different count boundaries inside one order cycle.
- The application has no trustworthy physical-preparation timestamp. A
  physical count therefore presents affected open/part-paid order items and
  requires the Manager to identify those already reflected in the measured
  balance. Their matching components become permanently count-absorbed and
  cannot be deducted when payment arrives. Unselected items remain eligible
  after payment. The workflow covers whole order-item quantities; staff must
  coordinate counts around partial preparation because the POS does not
  record prepared-unit quantities. Orders opened before the current tracking
  epoch are excluded from count review because they never deduct stock in that
  epoch. If they are prepared after a count, staff must recount and post the
  affected ingredients afterward.
- Short components retain their outstanding quantity. Later receipts retry
  only the eligible remainder when the purchase's physical `receivedAt` is
  later than the component's effective consumption time. Older or same-time
  receipts do not silently clear a discrepancy. A posted physical count
  absorbs outstanding shortages for its stock item. Parent consumption status
  summarizes components and is never the retry gate.
- Purchases for untracked items remain posted financial history and create no
  balance or movement. Mixed invoices update only tracked ingredients.
  Purchases received before an item's count are never added to that opening
  balance. A receipt posted after a count is eligible only if its recorded
  physical receipt time is after the count boundary.
- A refund, settlement reversal, or logical deletion does not prove that
  ingredients were returned. Posted consumption remains in stock history;
  unresolved quantity is cancelled, and an explicit count or adjustment is
  needed to record a real physical return. No automatic restoration may
  duplicate stock or cross a later count boundary.
- Cost recognition remains separate from stock eligibility. Saved theoretical
  estimates can use configured reference prices; moving-average values are
  actual only for components tracked at the consumption boundary. Reports
  identify actual, estimated, incomplete, legacy, and per-ingredient coverage
  rather than treating unknown quantities or costs as zero.
- The additive migration preserves prior balances in
  `legacy_inventory_balances`, clears the live balance and per-item tracking
  start, marks old order-level consumptions as legacy, and starts a current
  tracking epoch when the master inventory switch was already active. It does
  not synthesize component or movement history; only a posted physical count
  establishes a new per-item balance boundary.

Implementation sequence and acceptance checks are tracked as P14 / Stage 20
in `backend-backlog.md` and in the active checklist in `../current-left.md`.

## Purpose And Boundaries

Add Manager-and-Developer stock, purchase, recipe, and physical-count
workspace to the existing POS. This phase calculates gross profit only:

```text
gross profit = net sales - theoretical COGS
gross margin = gross profit / net sales * 100
```

Operating expenses such as wages, rent, and utilities are excluded. Supplier
accounts, purchase orders, dedicated waste or staff-consumption entry,
historical sales imports, and automatic portion-yield conversion are excluded.
The product remains one café, one branch, and one authoritative API/database.

## Stock Units And Valuation

- Each stock item has one base unit: grams, milliliters, or pieces.
- Purchase packs use named, item-specific conversions to base quantities.
  Kilograms convert to grams and liters convert to milliliters only through an
  explicit conversion. Never infer a weight-to-volume conversion.
- Quantities and fractional unit costs use exact decimal arithmetic. Monetary
  amounts are integer Toman. Derive unit cost from total value and exact base
  quantity; round only when posting a total monetary value, using deterministic
  half-up rounding. Display-rounded unit prices never drive calculations.
- Stock-item setup records the starting base-unit quantity and total stock value
  in Toman, including an explicit zero balance. Creating an item initializes
  its tracked balance and auditable opening entry. Do not reconstruct old sales
  or deduct stock for historical orders. Existing untracked items may be
  initialized once from stock-item setup; an opening balance cannot reset a
  tracked item.
- Stock-item setup may retain a reference purchase package: an active named
  unit conversion, quantity in that unit, and integer-Toman package price.
  Calculate the opening value server-side from that reference price and the
  resulting base-unit quantity, rounding only the final Toman amount half-up.
  Managers may enter opening stock as complete package count plus loose
  base-unit quantity or as one direct base-unit total. Both methods resolve to
  the same opening quantity and value. A zero quantity remains an explicit,
  tracked zero balance.
- Named conversion labels cannot equal the stock item's built-in base-unit
  token, because the POS must distinguish that built-in unit from named pack
  conversions. Package multiplication must be exact to the supported six
  decimal places, including at the maximum stored quantity.
- The reference package is a convenient starting value for later purchase
  drafts. It does not lock future purchase quantities or prices. Editing it
  does not create a movement, change a tracked balance, rewrite posted
  purchase lines, or change historical order-cost snapshots. Existing stock
  items without a reference package remain valid and may be configured later.
- Manager and Developer count entry is physical-count only and selects tracked stock items.
  If any observed quantity differs from its recorded quantity, require one
  shared reason for the whole count. Physical counts append adjustments and
  retain the reason with the count; a value-only difference does not require a
  quantity-discrepancy reason.
- Purchases and physical counts append inventory movements and update the
  current quantity and carrying value transactionally. Posted transactions
  are immutable; corrections append linked compensating movements.
- Moving-average valuation is maintained per stock item. Receipts use the
  entered direct cost in Toman; no tax, delivery, labor, or overhead is
  silently added.
- Archiving a stock item hides it from active stock-selection and management
  lists but retains its database history for accounting and audit. A new active
  stock item may reuse an archived item's name; names remain unique among
  active, non-archived stock items.

## Purchases, Recipes, And Cost Configuration

- A purchase records received time, optional supplier text, received lines,
  the selected purchase-unit conversion, exact received base quantity, and
  final direct cost in Toman. Posting is idempotent and creates movements.
- Stock-item setup does not ask Managers to enter a category. Keep the
  existing category value for compatibility. For piece-based stock, expose one
  optional count-per-package value; weight and volume stock retain named pack
  conversions.
- Purchase history uses the existing cursor pagination and supports supplier
  or stock-item search, status filtering, and a received-time range.
- A recipe contains a precise preparation name (for example, `Latte 50/50`)
  and a shared ingredient name (for example, `Latte`). Recipe variants may use
  different precise names while sharing the same ingredient name. The POS
  selects the precise recipe for costing; the shared name is the future-facing
  label for menu integration. A recipe contains measured components, each
  referring either to a stock item or another precise recipe, allowing reusable
  preparations such as an espresso dose. Reject circular recipe references.
- A product may use an ingredient-recipe configuration, a purchased-stock
  configuration, or an explicitly enabled estimated final cost. The estimate
  is an integer Toman amount per sold unit, or per kilogram for weighted
  products; zero is a configured value. It completes product costing without a
  recipe or stock component and is saved in order cost snapshots. It does not
  create ingredient requirements or stock movements. Enabling or disabling the
  estimate retains the saved recipe, purchased-stock, option, and extra-recipe
  configuration so a toggle does not erase ingredient data. Purchased desserts
  may include a configured recipe of direct extras when ingredient costing is
  active.
- An optional product-level served-alongside list may contain a stock item, a
  reusable ingredient recipe, or an independently estimated cost with its own
  name and integer Toman amount per parent sold unit. Estimated entries are
  complete cost inputs but do not create ingredient requirements; stock-item
  and recipe entries keep their existing deduction behavior. Switching an
  entry's mode retains its alternate configuration. The list applies to every
  selected product option and costing channel and is separate from the
  product's main ingredient recipe: choosing an existing recipe for another
  product inherits only that recipe's main components, not the source product's
  served-alongside list. Whole cakes use their actual sold unit; automatic
  slice-yield conversion is excluded.
- Save each estimated amount, scaled to the actual order-item quantity or
  weighted grams, in that item's costing snapshot when the order is created or
  edited. Tracked ingredient components continue to use the moving average
  when the order is fully paid, preserving the existing valuation timing and
  pending-receipt retry behavior. Persist order and item COGS totals as 64-bit
  integers so quantity-scaled estimates and mixed recipe costs can exceed the
  catalog's 32-bit per-unit price range. API amounts remain safe JavaScript
  integers.
- Option costing rules target named recipe components and may replace a
  component, change its quantity, or add ingredients. Resolve the base recipe,
  then individual option rules, then an explicitly configured exact option
  combination override. Reject ambiguous or conflicting rules.
- Manager recipe setup is product-first: choose an active menu product, then
  configure its active menu options. Each configured option has a complete
  recipe of its own, with components selected from active stock items or
  existing recipes and measured in the selected source's unit. Reuse the
  existing cycle-free recipe graph and costing snapshots. Keep legacy option
  rules and combination overrides readable and resolvable for existing
  configurations; new full-recipe option mappings take precedence for the
  selected option and cannot be combined ambiguously.
- Recipe previews resolve selected product options and show required stock
  quantities and current known cost. Missing recipe, stock, cost, or opening
  setup is explicitly incomplete; never substitute zero.
- An enabled estimated final cost is an explicit complete configuration,
  including when its value is zero. It contributes to theoretical COGS,
  gross-profit and gross-margin reports without appearing as a missing-recipe
  warning. Estimated costs remain separate from inventory component rows, so
  they are not deducted from stock. Ingredient-based served-alongside inputs
  can still be tracked and deducted alongside an estimated product cost.

## Order Snapshots And Stock Consumption

- Inventory costing is available to Managers before stock turnover is enabled.
  Purchase receipts update stock valuation, and Managers can configure recipes,
  preview product cost, and view gross-profit reports.
- A Manager can permanently enable stock turnover from Café Settings. Persist
  the enablement timestamp and audit the action. Enablement cannot be cleared
  or moved through the API or ORM.
- Before turnover is enabled, save order-item costing snapshots and recognize
  theoretical COGS when an order is fully paid. Record the recognition as
  untracked: do not deduct stock, create pending-consumption work, retry it, or
  restore stock for it later. Normal orders and payments continue unchanged.
- After turnover is enabled, apply stock deduction, shortage handling, pending
  retries, and restorations only to orders created at or after the enablement
  timestamp. Earlier orders remain available to gross-profit reporting when
  they have a cost recognition record, but are never backfilled into stock
  turnover, including when they remain open at enablement.
- Save a resolved costing snapshot for each order item. Unsettled content edits
  update their corresponding snapshots; catalog edits never rewrite saved
  historical recipes.
- Recognize theoretical item costs only when the whole order first becomes
  fully paid. Capture the cost snapshot using current moving averages. Partial
  payments have no consumption or gross-profit recognition. This cost
  recognition applies whether or not stock turnover is enabled.
- Deduct stock for the whole order in one transaction only if every required
  quantity is available. If any stock item is short, deduct nothing and create
  one pending-consumption record for the entire order. Checkout remains
  available.
- If an eligible, fully paid order is pending because a product has no complete
  costing configuration, saving that product's costing configuration resolves
  the missing item snapshot on that pending order and immediately retries the
  whole order. Never rewrite item snapshots that were already complete at
  payment. Keep the whole order pending without any deduction while any item
  snapshot is still incomplete or any required stock balance is unavailable.
  Once all item snapshots are complete and every required balance is tracked
  and sufficient, deduct the whole order atomically. The newly resolved item's
  theoretical cost uses the moving-average valuation available when its costing
  snapshot is resolved; actual movement value still uses the moving average at
  posting time.
- A posted receipt retries pending orders in full-payment order. Fulfill each
  fully cost-complete order in full only when every required item is available;
  do not reserve or consume partial ingredients. Actual movement value uses the
  moving average at posting time, while theoretical profit retains the saved
  item cost snapshots, including any item snapshot resolved after payment.
- Before posting a physical count, the Manager identifies pending orders whose
  ingredients are already included in the observed count. Reconcile those
  orders without another deduction, then establish the observed balance.
- Count history is bounded and newest-first, with server-side stock-item
  search, count kind/status filters, and a Tehran-calendar creation-time range.
- Later recipe or valuation setup does not rewrite completed historical item
  snapshots. Saving costing configuration may resolve an incomplete item on an
  eligible paid order that is still pending, then retry that entire order as
  described above. Do not backfill orders created before stock-turnover
  activation, orders without pending consumption, or orders that are no longer
  eligible. A later recipe setup does not silently turn an already posted or
  reconciled order into another stock movement.

## Corrections And Reporting

- Tender-method corrections do not affect inventory or profit.
- A settlement reversal that makes an order no longer fully paid restores its
  previously deducted stock. Deleting a recognized order also restores stock,
  including count-reconciled consumption, exactly once. Restore recorded
  carrying value, not the current recipe or current average cost.
- Cancel pending consumption when its sale loses eligibility. Never restore
  quantities that were neither deducted nor absorbed by a posted count.
- A reversal or deletion removes the sale and theoretical profit from its
  original reporting period. Physical return movements remain dated ledger
  events, and physical-count history is retained.
- Use bounded arbitrary date ranges with the existing Persian date controls
  and `Asia/Tehran` boundaries. Recognize net sales on whole-order full
  payment, after persisted catalog, item, and order discounts, using existing
  authoritative revenue allocation.
- Report per-product and café net sales, theoretical COGS, gross profit, gross
  margin, cost coverage, and pending-consumption status. Compute café margin
  from aggregate amounts, never from averaged product margins. Margin is
  unavailable when net sales are zero or cost completeness does not support a
  full aggregate.
- Product and served-alongside estimates flow into theoretical COGS and the
  gross-profit, sales-analytics, and pricing-report cost totals from the saved
  recognition snapshot. The inventory-ledger consumption estimate continues to
  represent ingredient stock movements only; manual estimates do not invent
  stock movements or carrying value.
- Calculate inventory-based period consumption from opening valuation,
  receipts, and closing valuation, with returns and count reconciliations
  explicit. Label arbitrary-period actual COGS as an estimate unless supported
  by physical-count boundaries. Show unresolved pending consumption, missing
  valuations, and variance. Compare theoretical and inventory-based COGS only
  over compatible coverage; variance cannot identify waste, staff use, or
  preparation mistakes.

## Authorization And Delivery

- Inventory configuration, purchases, counts, movements, pending consumption,
  and previews are available to Manager and Developer. Overview, sales-channel,
  sales analytics, gross-profit, and pricing-experiment views are Developer-only.
  Settlement commands remain available through Staff, Manager, and Developer
  order workflows and trigger
  stock recognition in the API. Staff, receipts, and public-menu DTOs never
  expose cost or margin data.
- Posting commands require idempotency keys. Editable configurations use
  version checks. Corrections are audited. Settlement recognition, count
  reconciliation, movement creation, and balance changes use database
  transactions and concurrency protection.
- Add validated shared contracts and OpenAPI documentation with each API
  implementation. Preserve the coordinated API/POS release and migration
  gates. Deployment and further commits/pushes require separate authorization.

## Delivery Stages

1. Approved planning baseline, schema, contracts, and migration.
2. Purchases, valuation, recipes, settlement integration, and count
   reconciliation.
3. Manager/Developer stock and costing panels, plus Developer gross-profit reports.
4. Integration, browser, migration/restore, and performance verification.

## Optional stock warning threshold — approved 11 November 2026

A Manager or Developer may set or clear `lowStockThreshold` per stock item in its base unit.
It is a nonnegative exact decimal with at most six fractional digits, null by
default. A tracked balance at or below a configured threshold needs attention;
an unset threshold does not create a low-stock alert. Untracked balances remain
unknown. Zero balances remain explicitly visible regardless of configuration.
Edits use Manager and Developer authorization, optimistic versioning and audit logs.
Thresholds are advisory only: no automatic purchase, stock write, forecast or
change to recipe costing/settlement recognition follows from an alert.

## Takeaway packaging — approved 12 November 2026

Managers enter packaging as normal stock items with purchase conversions and
valuation, then map stock items and positive base-unit quantities to each
product's takeaway packaging. Quantities are per sold unit, including weighted
products, and apply in addition to base/option recipes. Dine-in orders exclude
these components. Empty mappings mean no additional packaging cost.

Preview both channels. Save the selected packaging quantities and sale channel
in order cost snapshots; subsequent mapping changes affect future snapshots.
Full-payment costing, disabled-turnover behavior, all-or-nothing deductions,
shortages, retries, reversals and deletions include packaging through the same
ledger lifecycle. Setting an unpaid table order aside preserves its original
sale channel for costing. Reports group each product by dine-in/takeaway and
retain combined cafe totals without double counting. Historical records retain
existing costs; no packaging is backfilled. Manager authorization, decimal
validation, active-stock validation and optimistic version checks apply.

Manager workflow: add cups, containers and holders in `اقلام موجودی`, recording
base units, opening value or posted purchase costs. In `دستور تهیه و هزینه`,
select a product, add its `بسته‌بندی بیرون‌بر` rows and save the recipe/costing
configuration. Each row's quantity applies to one sold unit; a shared four-cup
holder can use 0.25 per cup. Preview `داخل کافه` and `بیرون‌بر` with the order-type
selector. In `سود ناخالص`, fully paid sales appear as separate channel rows for
the same product. Gross profit before turnover still includes packaging costs
without deducting packaging or ingredients.

## Conditional packaging and reusable channel recipes — approved 12 November 2026

Packaging rows can apply per unit, per complete group of N units, or once per
product in an order, with optional minimum and maximum product quantity. Count
the total quantity of that product across all order rows and options. Allocate
group packaging deterministically across rows using cumulative counts, without
fractional holders or duplicate charges. A two-unit group gives 0, 1, 1, 2
holders for quantities 1, 2, 3, 4. Different products do not share this count.

Managers can create and edit reusable named recipes without creating menu
products. A normal cookie recipe can contain cookie stock; a takeaway cookie
recipe can contain the normal cookie recipe plus its wrapper. Product costing
can override the complete base recipe and individual option recipes for takeaway.
Absent overrides inherit normal recipes. The Manager editor supports both recipe
versions and selection of either reusable nested recipe by name. Existing cycle,
active-reference, unit/yield, version, snapshot and turnover protections apply.
Recipe overrides are complete ingredient recipes; product-level packaging is
added afterward. Never put the same wrapper in both locations unless intended.

### Manager setup example: latte and cookie

1. In `اقلام موجودی`, create cookie, cookie wrapper, cup, cap and two-cup holder
   stock in PIECE units with their values or posted purchase costs.
2. In `دستورهای مشترک`, create `کوکی داخل کافه`, output one piece, containing
   one cookie stock item. Create `کوکی بیرون‌بر`, output one piece, containing
   one `کوکی داخل کافه` nested recipe and one cookie wrapper stock item.
3. In the latte's `دستور تهیه و هزینه`, include one `کوکی داخل کافه` as a nested
   recipe in its normal ingredients. Enable `دستور مواد بیرون‌بر جداگانه`, then
   replace that nested source with `کوکی بیرون‌بر` in the takeaway ingredients.
4. Add cup and cap packaging rows with quantity 1 and `برای هر واحد محصول`.
   Add the holder with quantity 1, `برای هر گروه کامل`, and group size 2.
   The cookie wrapper is already in the nested recipe; do not add it again.
5. Save, preview both channels with quantity 1 and 2, then inspect paid sales
   in `سود ناخالص`. Stock turnover can remain disabled throughout costing.

| Takeaway lattes in the order | Cups | Caps | Cookies | Wrappers | Two-cup holders |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 1 | 1 | 0 |
| 2 | 2 | 2 | 2 | 2 | 1 |
| 3 | 3 | 3 | 3 | 3 | 1 |
| 4 | 4 | 4 | 4 | 4 | 2 |

Counts include split rows/options of this product. A different drink does not
contribute to this product's holder groups. For a one-time package on quantities
2 through 3, use `یک بار برای محصول در سفارش` with minimum 2 and maximum 3.

## Phase 1 packaging cost and price history — updated 18 November 2026

The café does not charge a separate packaging fee. Packaging is a cost of
takeaway products, not a source of revenue. Gross-profit reports include those
material costs in product COGS and do not show packaging revenue, recovery, or a
separate economics breakdown.

Direct takeaway-packaging mappings are included in future cost snapshots.
Managers can also mark a stock item as packaging material. That classification
follows the stock item through nested recipes, so packaging in a reusable
takeaway preparation remains part of the product's cost. Dine-in costing does
not include takeaway packaging.

Catalog price history continues to record product and option prices, overrides,
discounts, actors, and effective-time certainty. It does not create or report a
separate packaging-fee price dimension. Historical order and price records stay
unchanged. Existing `PACKING` catalog entries are disabled for new sales; old
orders keep their recorded totals and snapshots.

## Product accompaniments and no-option recipes, 18 November 2026

The product costing editor may save a distinct base recipe for the empty
selection of an optional menu-option group. This recipe is used when no option
is selected; configured full recipes for selected options continue to resolve
as before. Keep the base recipe distinct from the first option's recipe.

Managers may optionally add one or more items served alongside a product. Each
entry is an active stock item or reusable recipe with a positive quantity. These
entries apply to every option selection and channel, participate in previews,
order snapshots, theoretical costing, and the existing stock lifecycle, and
remain product-level configuration. They are not copied into reusable recipe
components when another product selects an existing main ingredient recipe.

## Reporting calculation clarifications, 15 November 2026

- Fixed-price option variants use selections per product unit. A line with two
  units and two identical option selections has the same variant as one unit
  with one selection. Partial selections may produce a fractional reporting
  quantity. Order-entry option counts remain integers.
- Operational and financial analytics use order-item settlement allocations
  for recorded revenue. Product/category/option filters retain their existing
  behavior and dates follow their distinct time bases. Packaging material costs
  remain part of product COGS.
- Pricing simulations apply changes to historical line snapshots. Fixed-price
  options use their recorded line counts once; weighted products and options
  use their recorded grams and pricing mode. Packaging material costs remain
  part of each affected product's COGS; there is no separate packaging-fee
  target or revenue adjustment.
- Observed experiment break-even compares the earlier and later contribution
  per unit, including recorded cost changes. The whole-group calculation
  applies earlier unit contribution to the later mix once per sale cohort;
  overlapping target rows must not be summed. A cost increase that outweighs a
  price increase does not produce a positive tolerable volume decline.
- Hypothetical scenario break-even requires complete variable costs for the
  affected cohort. Missing costs elsewhere still suppress café-wide full
  contribution, margin, fixed-cost coverage, and operating surplus.
- Experiment option-history matching requires the product-specific event
  emitted by catalog history. Both previous and proposed prices use the
  recorded effective-price dimension when present, including sale discounts.
