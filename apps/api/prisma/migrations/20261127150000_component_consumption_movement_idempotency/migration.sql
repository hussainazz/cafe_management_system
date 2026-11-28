-- Component-level partial deductions can create multiple movements for the same
-- order and stock item as later receipts resolve outstanding quantities.
-- Keep the old one-per-order guard only for legacy movements without a component.
DROP INDEX IF EXISTS "inventory_movements_order_stock_kind_key";

CREATE UNIQUE INDEX "inventory_movements_legacy_order_stock_kind_key"
  ON "inventory_movements" ("orderConsumptionId", "stockItemId", "kind")
  WHERE "orderConsumptionId" IS NOT NULL AND "orderConsumptionComponentId" IS NULL;
