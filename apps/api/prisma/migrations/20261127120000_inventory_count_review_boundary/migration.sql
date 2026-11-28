ALTER TABLE "inventory_counts"
  ADD COLUMN "orderItemDecisions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "inventory_counts" SET "measuredAt" = "createdAt";
