ALTER TABLE "order_consumptions"
  DROP CONSTRAINT "order_consumptions_resolution_matches_status";

ALTER TABLE "order_consumptions"
  ADD CONSTRAINT "order_consumptions_resolution_matches_status" CHECK (
    ("status" IN ('PENDING', 'PARTIALLY_POSTED') AND "resolvedAt" IS NULL)
    OR ("status" NOT IN ('PENDING', 'PARTIALLY_POSTED') AND "resolvedAt" IS NOT NULL)
  );
