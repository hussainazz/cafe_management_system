CREATE TYPE "PurchaseInventoryOutcome" AS ENUM ('APPLIED', 'UNTRACKED', 'INCLUDED_IN_COUNT');

ALTER TABLE "purchase_lines"
  ADD COLUMN "inventoryOutcome" "PurchaseInventoryOutcome";
