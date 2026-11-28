import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Client } from "pg";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { retryPendingConsumptions } from "../src/modules/inventory/inventory.service.js";

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(apiRoot, ".env.test") });

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.DATABASE_URL !== databaseUrl) {
  throw new Error("Inventory migration rehearsal requires matching DATABASE_URL and TEST_DATABASE_URL values.");
}
const target = new URL(databaseUrl);
if (target.hostname !== "127.0.0.1" || target.port !== "5433" || target.pathname !== "/cafe_management_test") {
  throw new Error("Inventory migration rehearsal is restricted to cafe_management_test on 127.0.0.1:5433.");
}

const migrationRoot = join(apiRoot, "prisma", "migrations");
const entries = (await readdir(migrationRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
const inventoryEpochMigration = entries.indexOf("20261127100000_independent_ingredient_tracking");
if (entries.length < 2 || inventoryEpochMigration < 1) throw new Error("The independent ingredient migration was not found for this rehearsal.");

const temporaryDirectory = await mkdtemp(join(apiRoot, ".inventory-upgrade-rehearsal-"));
const temporaryMigrations = join(temporaryDirectory, "migrations");
const temporaryConfig = join(temporaryDirectory, "prisma.config.ts");
const prismaCliPath = resolve(apiRoot, "../../node_modules/prisma/build/index.js");
const environment = { ...process.env, DATABASE_URL: databaseUrl, TEST_DATABASE_URL: databaseUrl };

function run(args: string[]) {
  const result = spawnSync(process.execPath, [prismaCliPath, ...args], { cwd: apiRoot, env: environment, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`Prisma ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`);
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
}

let passed = false;
try {
  await mkdir(temporaryMigrations);
  await writeFile(join(temporaryMigrations, "migration_lock.toml"), 'provider = "postgresql"\n');
  for (const name of entries.slice(0, inventoryEpochMigration)) await cp(join(migrationRoot, name), join(temporaryMigrations, name), { recursive: true });
  await writeFile(temporaryConfig, `import { defineConfig, env } from "prisma/config";\nexport default defineConfig({ schema: ${JSON.stringify(join(apiRoot, "prisma", "schema.prisma"))}, migrations: { path: ${JSON.stringify(temporaryMigrations)} }, engine: "classic", datasource: { url: env("DATABASE_URL") } });\n`);

  run(["migrate", "reset", "--force", "--skip-generate", "--skip-seed", "--config", temporaryConfig]);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  let categoryId = "";
  try {
    const category = await prisma.category.create({ data: { name: `Inventory migration upgrade ${Date.now()}`, displayOrder: 999 } });
    categoryId = category.id;
  } finally {
    await prisma.$disconnect();
  }

  const legacyBalanceClient = new Client({ connectionString: databaseUrl });
  await legacyBalanceClient.connect();
  try {
    await legacyBalanceClient.query(`
      INSERT INTO "users" ("id", "username", "passwordHash", "role", "updatedAt")
      VALUES ('10000000-0000-4000-8000-000000000091', 'inventory.legacy.upgrade', 'hash', 'DEVELOPER', CURRENT_TIMESTAMP);
      INSERT INTO "stock_items" ("id", "name", "category", "baseUnit", "createdById", "updatedAt")
      VALUES ('20000000-0000-4000-8000-000000000091', 'Legacy populated stock', 'Ingredients', 'GRAM', '10000000-0000-4000-8000-000000000091', CURRENT_TIMESTAMP);
      INSERT INTO "inventory_balances" ("stockItemId", "quantityOnHand", "carryingValueAmount", "trackingStartedAt", "updatedAt")
      VALUES ('20000000-0000-4000-8000-000000000091', 125.5, 25100, '2026-10-07T08:00:00.000Z', CURRENT_TIMESTAMP);
      INSERT INTO "cafe_settings" ("id", "inventoryActivatedAt", "updatedAt")
      VALUES ('30000000-0000-4000-8000-000000000091', '2026-10-01T08:00:00.000Z', CURRENT_TIMESTAMP);
      INSERT INTO "inventory_counts" ("id", "kind", "status", "createdById", "postedAt", "createdAt", "updatedAt")
      VALUES ('31000000-0000-4000-8000-000000000091', 'OPENING', 'POSTED', '10000000-0000-4000-8000-000000000091', '2026-10-07T08:00:00.000Z', '2026-10-07T08:00:00.000Z', CURRENT_TIMESTAMP);
      INSERT INTO "inventory_count_lines" ("id", "countId", "stockItemId", "observedQuantity", "observedValueAmount")
      VALUES ('32000000-0000-4000-8000-000000000091', '31000000-0000-4000-8000-000000000091', '20000000-0000-4000-8000-000000000091', 130.5, 25600);
      INSERT INTO "inventory_movements" ("id", "stockItemId", "kind", "quantityDelta", "valueDeltaAmount", "inventoryCountLineId", "createdById", "occurredAt")
      VALUES ('33000000-0000-4000-8000-000000000091', '20000000-0000-4000-8000-000000000091', 'OPENING_COUNT', 130.5, 25600, '32000000-0000-4000-8000-000000000091', '10000000-0000-4000-8000-000000000091', '2026-10-07T08:00:00.000Z');
    `);
    await legacyBalanceClient.query(
      `INSERT INTO "products" ("id", "categoryId", "name", "priceAmount", "preparationDeadlineMinutes", "displayOrder")
       VALUES ('40000000-0000-4000-8000-000000000091', $1, 'Legacy pending upgrade product', 1000, 5, 1)`,
      [categoryId],
    );
    await legacyBalanceClient.query(`
      INSERT INTO "orders" ("id", "orderNumber", "createdById", "channel", "state", "paymentStatus", "subtotalAmount", "totalAmount", "paidAmount", "balanceAmount", "updatedAt")
      VALUES ('50000000-0000-4000-8000-000000000091', 'LEGACY-UPGRADE-PENDING', '10000000-0000-4000-8000-000000000091', 'TAKEAWAY', 'CLOSED', 'PAID', 1000, 1000, 1000, 0, CURRENT_TIMESTAMP);
      INSERT INTO "order_items" ("id", "orderId", "productId", "productNameSnapshot", "basePriceSnapshot", "quantity", "lineTotalAmount", "displayOrder")
      VALUES ('60000000-0000-4000-8000-000000000091', '50000000-0000-4000-8000-000000000091', '40000000-0000-4000-8000-000000000091', 'Legacy pending upgrade product', 1000, 1, 1000, 0);
      INSERT INTO "payment_settlements" ("id", "orderId", "recordedById", "idempotencyKey", "totalAmount")
      VALUES ('70000000-0000-4000-8000-000000000091', '50000000-0000-4000-8000-000000000091', '10000000-0000-4000-8000-000000000091', 'legacy-upgrade-pending-settlement', 1000);
      INSERT INTO "settlement_allocations" ("id", "settlementId", "orderItemId", "quantity", "amount")
      VALUES ('71000000-0000-4000-8000-000000000091', '70000000-0000-4000-8000-000000000091', '60000000-0000-4000-8000-000000000091', 1, 1000);
      INSERT INTO "payments" ("id", "settlementId", "method", "amount")
      VALUES ('72000000-0000-4000-8000-000000000091', '70000000-0000-4000-8000-000000000091', 'CASH', 1000);
      INSERT INTO "order_consumptions" ("id", "orderId", "cycleNumber", "paymentSettlementId", "status", "recognizedById", "recognizedAt", "knownCogsAmount", "isCostComplete", "costSnapshot", "updatedAt")
      VALUES ('80000000-0000-4000-8000-000000000091', '50000000-0000-4000-8000-000000000091', 1, '70000000-0000-4000-8000-000000000091', 'PENDING', '10000000-0000-4000-8000-000000000091', '2026-10-12T08:00:00.000Z', 500, false, '[]'::jsonb, CURRENT_TIMESTAMP);
      INSERT INTO "order_consumption_items" ("id", "orderConsumptionId", "orderItemId", "productNameSnapshot", "quantity", "knownCogsAmount", "isCostComplete", "costSnapshot")
      VALUES ('90000000-0000-4000-8000-000000000091', '80000000-0000-4000-8000-000000000091', '60000000-0000-4000-8000-000000000091', 'Legacy pending upgrade product', 1, 500, false, '{"components":[]}'::jsonb);
      INSERT INTO "inventory_movements" ("id", "stockItemId", "kind", "quantityDelta", "valueDeltaAmount", "orderConsumptionId", "createdById", "occurredAt")
      VALUES ('a0000000-0000-4000-8000-000000000091', '20000000-0000-4000-8000-000000000091', 'ORDER_CONSUMPTION', -5, -500, '80000000-0000-4000-8000-000000000091', '10000000-0000-4000-8000-000000000091', '2026-10-12T08:00:00.000Z');
    `);
  } finally {
    await legacyBalanceClient.end();
  }

  const deployOutput = run(["migrate", "deploy", "--config", "prisma.config.ts"]);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query(
      `SELECT
         (SELECT count(*)::int FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS migration_count,
         (SELECT count(*)::int FROM "categories" WHERE id = $1) AS prior_data,
         (SELECT "quantityOnHand"::text || ':' || "carryingValueAmount"::text || ':' || COALESCE("previousTrackingStartedAt"::text, 'null') FROM "legacy_inventory_balances" WHERE "stockItemId" = '20000000-0000-4000-8000-000000000091') AS legacy_balance,
         (SELECT "quantityOnHand"::text || ':' || "carryingValueAmount"::text || ':' || COALESCE("trackingStartedAt"::text, 'null') FROM "inventory_balances" WHERE "stockItemId" = '20000000-0000-4000-8000-000000000091') AS current_balance,
         (SELECT "status"::text || ':' || "isLegacy"::text || ':' || COALESCE("inventoryEpochStartedAt"::text, 'null') FROM "order_consumptions" WHERE id = '80000000-0000-4000-8000-000000000091') AS legacy_consumption,
         (SELECT count(*)::int FROM "order_consumption_items" WHERE "orderConsumptionId" = '80000000-0000-4000-8000-000000000091') AS legacy_consumption_items,
         (SELECT count(*)::int FROM "order_consumption_components" WHERE "orderConsumptionId" = '80000000-0000-4000-8000-000000000091') AS legacy_components,
         (SELECT count(*)::int FROM "inventory_movements" WHERE "orderConsumptionId" = '80000000-0000-4000-8000-000000000091' AND "kind" = 'ORDER_CONSUMPTION') AS legacy_movements,
         (SELECT "inventoryTrackingEpochStartedAt" FROM "cafe_settings" WHERE id = '30000000-0000-4000-8000-000000000091') AS new_epoch,
         to_regclass('public.stock_items') AS stock_items,
         to_regclass('public.inventory_movements') AS inventory_movements,
         to_regclass('public.inventory_movements_legacy_order_stock_kind_key') AS legacy_movement_guard,
         to_regclass('public.order_consumptions') AS order_consumptions`,
      [categoryId],
    );
    const row = result.rows[0];
    if (row?.migration_count !== entries.length || row.prior_data !== 1 || row.legacy_balance?.startsWith("125.500000:25100:") !== true || row.current_balance?.startsWith("0.000000:0:null") !== true || row.legacy_consumption !== "PENDING:true:null" || row.legacy_consumption_items !== 1 || row.legacy_components !== 0 || row.legacy_movements !== 1 || !row.new_epoch || row.stock_items !== "stock_items" || row.inventory_movements !== "inventory_movements" || row.legacy_movement_guard !== "inventory_movements_legacy_order_stock_kind_key" || row.order_consumptions !== "order_consumptions") {
      throw new Error(`Upgrade verification failed: ${JSON.stringify(row)}`);
    }
    if (!deployOutput.includes(entries.at(-1)!)) throw new Error("Prisma did not report applying the inventory-costing migration during upgrade.");

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
    try {
      const epoch = new Date(row.new_epoch as string | Date);
      const opening = await prisma.inventoryCount.create({ data: {
        kind: "OPENING", status: "POSTED", createdById: "10000000-0000-4000-8000-000000000091", postedAt: epoch, measuredAt: epoch,
        lines: { create: { stockItemId: "20000000-0000-4000-8000-000000000091", observedQuantity: "100", observedValueAmount: 10_000 } },
      }, include: { lines: true } });
      await prisma.inventoryMovement.create({ data: {
        stockItemId: "20000000-0000-4000-8000-000000000091", kind: "OPENING_COUNT", quantityDelta: "100", valueDeltaAmount: 10_000,
        inventoryCountLineId: opening.lines[0]!.id, createdById: "10000000-0000-4000-8000-000000000091", occurredAt: epoch,
      } });
      if (await prisma.inventoryMovement.count({ where: { stockItemId: "20000000-0000-4000-8000-000000000091", kind: "OPENING_COUNT" } }) !== 2) {
        throw new Error("The new epoch opening could not coexist with the preserved legacy opening.");
      }
      await prisma.order.update({ where: { id: "50000000-0000-4000-8000-000000000091" }, data: { createdAt: new Date(epoch.getTime() + 1_000) } });
      await prisma.inventoryBalance.update({ where: { stockItemId: "20000000-0000-4000-8000-000000000091" }, data: { quantityOnHand: "100", carryingValueAmount: 10_000, trackingStartedAt: epoch } });
      await prisma.orderConsumptionComponent.create({ data: {
        orderConsumptionId: "80000000-0000-4000-8000-000000000091",
        orderItemId: "60000000-0000-4000-8000-000000000091",
        stockItemId: "20000000-0000-4000-8000-000000000091",
        requiredQuantity: new Prisma.Decimal(5), outstandingQuantity: new Prisma.Decimal(5),
        effectiveAt: new Date(epoch.getTime() + 2_000), trackingStartedAt: epoch, trackingEligible: true,
        status: "PENDING_SHORTAGE", costSnapshot: { quantity: "5" },
      } });
      const retries = await prisma.$transaction((tx) => retryPendingConsumptions(tx, "10000000-0000-4000-8000-000000000091", new Date(epoch.getTime() + 10_000), new Map([["20000000-0000-4000-8000-000000000091", { receivedAt: new Date(epoch.getTime() + 5_000), remainingQuantity: new Prisma.Decimal(5) }]])));
      const afterRetry = await prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: "20000000-0000-4000-8000-000000000091" } });
      if (retries !== 0 || afterRetry.quantityOnHand.toString() !== "100" || await prisma.inventoryMovement.count({ where: { orderConsumptionId: "80000000-0000-4000-8000-000000000091", kind: "ORDER_CONSUMPTION" } }) !== 1) {
        throw new Error("A legacy pending consumption was retried after the migration cutover.");
      }
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    await client.end();
  }

  passed = true;
  console.info(`Inventory migration upgrade passed on cafe_management_test: ${inventoryEpochMigration} earlier migrations plus the independent inventory migration set applied; legacy balances, opening movements, and pending sales were preserved, a new opening coexisted with its legacy predecessor, and the legacy sale was excluded from component retry.`);
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
  if (!passed) {
    const reset = spawnSync("pnpm", ["--filter", "@cafe/api", "test:db:reset"], { cwd: resolve(apiRoot, "../.."), env: environment, encoding: "utf8" });
    if (reset.status !== 0) throw new Error(`The authorized isolated test database cleanup failed:\n${reset.stdout}\n${reset.stderr}`);
  }
}
