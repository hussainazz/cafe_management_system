ALTER TYPE "OrderConsumptionComponentStatus" ADD VALUE 'REUSED_PRIOR_CYCLE';

ALTER TABLE "order_consumption_components"
  ADD COLUMN "reusedPriorCycleQuantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
  ADD COLUMN "reusedFromComponentId" TEXT;

ALTER TABLE "order_consumption_components"
  DROP CONSTRAINT "order_consumption_components_quantities_nonnegative",
  ADD CONSTRAINT "order_consumption_components_quantities_nonnegative" CHECK (
    "deductedQuantity" >= 0 AND "countAbsorbedQuantity" >= 0 AND
    "reusedPriorCycleQuantity" >= 0 AND "preTrackingQuantity" >= 0 AND
    "outstandingQuantity" >= 0 AND "cancelledQuantity" >= 0
  ),
  DROP CONSTRAINT "order_consumption_components_quantity_conserved",
  ADD CONSTRAINT "order_consumption_components_quantity_conserved" CHECK (
    "requiredQuantity" = "deductedQuantity" + "countAbsorbedQuantity" +
      "reusedPriorCycleQuantity" + "preTrackingQuantity" + "outstandingQuantity" + "cancelledQuantity"
  ),
  ADD CONSTRAINT "order_consumption_components_reused_from_fkey"
    FOREIGN KEY ("reusedFromComponentId") REFERENCES "order_consumption_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "order_consumption_components_reused_from_idx"
  ON "order_consumption_components"("reusedFromComponentId");
