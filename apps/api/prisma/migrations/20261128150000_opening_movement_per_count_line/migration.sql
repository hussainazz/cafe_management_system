-- Historical opening movements are retained when the independent-tracking
-- migration starts a new epoch. Permit the new opening count while keeping
-- each count line idempotent via the existing unique inventoryCountLineId
-- constraint. The application locks the stock balance and initializes it
-- only when trackingStartedAt is null.
DROP INDEX "inventory_movements_one_opening_per_stock";
