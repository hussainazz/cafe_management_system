ALTER TYPE "OrderConsumptionStatus" ADD VALUE 'PARTIALLY_POSTED';

CREATE TYPE "OrderConsumptionComponentStatus" AS ENUM (
  'POSTED',
  'PRE_TRACKING',
  'PENDING_SHORTAGE',
  'PARTIALLY_POSTED',
  'RECONCILED',
  'CANCELLED'
);

ALTER TABLE "cafe_settings"
  ADD COLUMN "inventoryTrackingEpochStartedAt" TIMESTAMP(3);

ALTER TABLE "inventory_counts"
  ADD COLUMN "absorbedOrderItems" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Existing activation dates predate component-level evidence. Start a clean
-- turnover epoch at this migration, preserving the master activation setting.
UPDATE "cafe_settings"
SET "inventoryTrackingEpochStartedAt" = CURRENT_TIMESTAMP
WHERE "inventoryActivatedAt" IS NOT NULL;

ALTER TABLE "order_consumptions"
  ADD COLUMN "inventoryEpochStartedAt" TIMESTAMP(3),
  ADD COLUMN "isLegacy" BOOLEAN NOT NULL DEFAULT false;

-- Old order-level rows have no trustworthy component allocation. Keep them
-- for historical reporting, but never retry or synthesize their components.
UPDATE "order_consumptions" SET "isLegacy" = true;

-- A legacy tracking timestamp alone does not prove a physical count. Preserve
-- every old balance as a separate baseline, then make the live, untracked
-- balance empty to satisfy the inventory invariant and prevent old values
-- from entering the new reporting epoch.
CREATE TABLE "legacy_inventory_balances" (
  "stockItemId" TEXT NOT NULL,
  "quantityOnHand" DECIMAL(20,6) NOT NULL,
  "carryingValueAmount" INTEGER NOT NULL,
  "previousTrackingStartedAt" TIMESTAMP(3),
  "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "legacy_inventory_balances_pkey" PRIMARY KEY ("stockItemId"),
  CONSTRAINT "legacy_inventory_balances_quantity_nonnegative" CHECK ("quantityOnHand" >= 0),
  CONSTRAINT "legacy_inventory_balances_value_nonnegative" CHECK ("carryingValueAmount" >= 0),
  CONSTRAINT "legacy_inventory_balances_stock_item_fkey"
    FOREIGN KEY ("stockItemId") REFERENCES "stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "legacy_inventory_balances" (
  "stockItemId", "quantityOnHand", "carryingValueAmount", "previousTrackingStartedAt"
)
SELECT "stockItemId", "quantityOnHand", "carryingValueAmount", "trackingStartedAt"
FROM "inventory_balances";

UPDATE "inventory_balances"
SET "quantityOnHand" = 0, "carryingValueAmount" = 0, "trackingStartedAt" = NULL;

CREATE TABLE "order_consumption_components" (
  "id" TEXT NOT NULL,
  "orderConsumptionId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "stockItemId" TEXT NOT NULL,
  "requiredQuantity" DECIMAL(20,6) NOT NULL,
  "deductedQuantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
  "countAbsorbedQuantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
  "preTrackingQuantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
  "outstandingQuantity" DECIMAL(20,6) NOT NULL,
  "cancelledQuantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
  "effectiveAt" TIMESTAMP(3) NOT NULL,
  "processedAt" TIMESTAMP(3),
  "trackingStartedAt" TIMESTAMP(3),
  "inventoryEpochStartedAt" TIMESTAMP(3),
  "trackingEligible" BOOLEAN NOT NULL DEFAULT false,
  "status" "OrderConsumptionComponentStatus" NOT NULL,
  "knownCostAmount" BIGINT,
  "costBasis" TEXT,
  "costSnapshot" JSONB NOT NULL,
  "reconciledCountId" TEXT,
  "reconciledAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_consumption_components_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_consumption_components_required_positive" CHECK ("requiredQuantity" > 0),
  CONSTRAINT "order_consumption_components_quantities_nonnegative" CHECK (
    "deductedQuantity" >= 0 AND "countAbsorbedQuantity" >= 0 AND
    "preTrackingQuantity" >= 0 AND "outstandingQuantity" >= 0 AND
    "cancelledQuantity" >= 0
  ),
  CONSTRAINT "order_consumption_components_quantity_conserved" CHECK (
    "requiredQuantity" = "deductedQuantity" + "countAbsorbedQuantity" +
      "preTrackingQuantity" + "outstandingQuantity" + "cancelledQuantity"
  ),
  CONSTRAINT "order_consumption_components_consumption_fkey"
    FOREIGN KEY ("orderConsumptionId") REFERENCES "order_consumptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_consumption_components_item_fkey"
    FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_consumption_components_stock_item_fkey"
    FOREIGN KEY ("stockItemId") REFERENCES "stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_consumption_components_count_fkey"
    FOREIGN KEY ("reconciledCountId") REFERENCES "inventory_counts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "order_consumption_components_order_item_stock_key"
  ON "order_consumption_components"("orderConsumptionId", "orderItemId", "stockItemId");
CREATE INDEX "order_consumption_components_stock_status_effective_idx"
  ON "order_consumption_components"("stockItemId", "status", "effectiveAt", "id");
CREATE INDEX "order_consumption_components_consumption_status_idx"
  ON "order_consumption_components"("orderConsumptionId", "status");
CREATE INDEX "order_consumption_components_order_item_stock_idx"
  ON "order_consumption_components"("orderItemId", "stockItemId");

CREATE TABLE "inventory_count_order_item_absorptions" (
  "countId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "stockItemId" TEXT NOT NULL,
  "quantity" DECIMAL(20,6) NOT NULL,
  "absorbedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_count_order_item_absorptions_pkey" PRIMARY KEY ("orderItemId", "stockItemId"),
  CONSTRAINT "inventory_count_order_item_absorptions_quantity_positive" CHECK ("quantity" > 0),
  CONSTRAINT "inventory_count_order_item_absorptions_count_fkey"
    FOREIGN KEY ("countId") REFERENCES "inventory_counts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "inventory_count_order_item_absorptions_item_fkey"
    FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "inventory_count_order_item_absorptions_stock_item_fkey"
    FOREIGN KEY ("stockItemId") REFERENCES "stock_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "inventory_count_order_item_absorptions_count_absorbed_idx"
  ON "inventory_count_order_item_absorptions"("countId", "absorbedAt");

ALTER TABLE "inventory_movements"
  ADD COLUMN "orderConsumptionComponentId" TEXT,
  ADD CONSTRAINT "inventory_movements_order_component_fkey"
    FOREIGN KEY ("orderConsumptionComponentId") REFERENCES "order_consumption_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "inventory_movements_order_component_idx"
  ON "inventory_movements"("orderConsumptionComponentId");

CREATE INDEX "order_consumptions_legacy_status_recognized_idx"
  ON "order_consumptions"("isLegacy", "status", "recognizedAt", "id");

CREATE OR REPLACE FUNCTION preserve_inventory_activation() RETURNS TRIGGER AS $$
BEGIN
  IF OLD."inventoryActivatedAt" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Inventory activation cannot be removed';
    END IF;
    IF NEW."inventoryActivatedAt" IS DISTINCT FROM OLD."inventoryActivatedAt" THEN
      RAISE EXCEPTION 'Inventory activation cannot be changed';
    END IF;
  END IF;
  IF OLD."inventoryTrackingEpochStartedAt" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Inventory tracking epoch cannot be removed';
    END IF;
    IF NEW."inventoryTrackingEpochStartedAt" IS DISTINCT FROM OLD."inventoryTrackingEpochStartedAt" THEN
      RAISE EXCEPTION 'Inventory tracking epoch cannot be changed';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW."inventoryTrackingEpochStartedAt" IS NOT NULL AND NEW."inventoryActivatedAt" IS NULL THEN
    RAISE EXCEPTION 'Inventory tracking epoch requires master activation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
