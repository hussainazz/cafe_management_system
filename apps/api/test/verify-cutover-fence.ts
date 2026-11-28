import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Client } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(apiRoot, ".env.test") });
const configuredUrl = process.env.TEST_DATABASE_URL;
if (!configuredUrl || process.env.DATABASE_URL !== configuredUrl) {
  throw new Error("The fence rehearsal requires matching test database URLs.");
}
const target = new URL(configuredUrl);
if (target.hostname !== "127.0.0.1" || target.port !== "5433" || target.pathname !== "/cafe_management_test" || target.searchParams.has("options")) {
  throw new Error("The fence rehearsal is restricted to the isolated local test PostgreSQL server.");
}

const databaseName = `cafe_fence_${randomBytes(5).toString("hex")}_test`;
const adminUrl = new URL(target); adminUrl.pathname = "/postgres"; adminUrl.search = "";
const isolatedUrl = new URL(target); isolatedUrl.pathname = `/${databaseName}`;
const migrationUrl = new URL(isolatedUrl);
migrationUrl.searchParams.set("options", "-c default_transaction_read_only=off");
const migrationEntries = await readdir(join(apiRoot, "prisma/migrations"), { withFileTypes: true });
const expectedMigrations = migrationEntries.filter((entry) => entry.isDirectory()).length;
const admin = new Client({ connectionString: adminUrl.toString() });
let created = false;
await admin.connect();
try {
  await admin.query(`CREATE DATABASE "${databaseName}" TEMPLATE template0`);
  created = true;
  await admin.query(`REVOKE CONNECT ON DATABASE "${databaseName}" FROM PUBLIC`);

  // Database settings do not affect sessions that were already connected.
  const stale = new Client({ connectionString: isolatedUrl.toString() });
  stale.on("error", () => {});
  await stale.connect();
  const stalePid = (await stale.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0]!.pid;
  await admin.query(`ALTER DATABASE "${databaseName}" SET default_transaction_read_only = on`);
  if ((await stale.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only !== "off") throw new Error("Unexpected existing-session behavior.");
  await stale.query("BEGIN");
  await stale.query("CREATE TABLE old_session_probe (id integer)");
  await stale.query("ROLLBACK");
  await admin.query("SELECT pg_terminate_backend($1)", [stalePid]);
  await stale.end().catch(() => {});

  const ordinary = new Client({ connectionString: isolatedUrl.toString() });
  await ordinary.connect();
  try {
    if ((await ordinary.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only !== "on") throw new Error("A new session was not read-only.");
    let blocked = false;
    try { await ordinary.query("CREATE TABLE ordinary_write_probe (id integer)"); }
    catch (error) { if ((error as { code?: string }).code === "25006") blocked = true; else throw error; }
    if (!blocked) throw new Error("The ordinary write was not blocked.");
  } finally { await ordinary.end(); }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isolatedUrl.toString() }) });
  let prismaBlocked = false;
  try {
    const state = await prisma.$queryRaw<Array<{ mode: string }>>`SELECT current_setting('transaction_read_only') AS mode`;
    if (state[0]?.mode !== "on") throw new Error("The Prisma session was not read-only.");
    await prisma.$transaction((tx) => tx.$executeRawUnsafe("CREATE TABLE prisma_write_probe (id integer)"), { isolationLevel: "ReadCommitted" });
  }
  catch (error) {
    if (String(error).includes("read-only transaction")) prismaBlocked = true;
    else throw error;
  }
  finally { await prisma.$disconnect(); }
  if (!prismaBlocked) throw new Error("An ordinary Prisma transaction bypassed the fence.");

  // Prisma's CLI accepts this connection-string option; PGOPTIONS alone was
  // not honored in rehearsal. Never print the URL, which contains credentials.
  const migration = spawnSync(process.execPath, [resolve(apiRoot, "../../node_modules/prisma/build/index.js"), "migrate", "deploy", "--config", "prisma.config.ts"], {
    cwd: apiRoot, env: { ...process.env, DATABASE_URL: migrationUrl.toString() }, encoding: "utf8", timeout: 120_000,
  });
  if (migration.status !== 0) throw new Error(`Prisma migration through the fence failed with status ${migration.status ?? "unknown"}.`);
  const verify = new Client({ connectionString: isolatedUrl.toString() });
  await verify.connect();
  try {
    const readOnly = (await verify.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only;
    const count = (await verify.query<{ count: number }>('SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')).rows[0]?.count;
    if (readOnly !== "on" || count !== expectedMigrations) throw new Error("The fence or migration verification failed.");
  } finally { await verify.end(); }

  const backupDirectory = await mkdtemp(join(tmpdir(), "cafe-fence-backup-"));
  try {
    const backupPath = join(backupDirectory, "fence-test.dump");
    const backupEnvironment = { ...process.env, PGHOST: target.hostname, PGPORT: target.port, PGUSER: decodeURIComponent(target.username), PGPASSWORD: decodeURIComponent(target.password), PGDATABASE: databaseName };
    const dump = spawnSync("pg_dump", ["--format=custom", "--no-owner", "--no-acl", "--no-password", "--file", backupPath], { env: backupEnvironment, encoding: "utf8", timeout: 120_000 });
    if (dump.status !== 0) throw new Error("A read-only session could not create the test backup.");
    const list = spawnSync("pg_restore", ["--list", backupPath], { encoding: "utf8", timeout: 120_000 });
    if (list.status !== 0 || !list.stdout.includes("_prisma_migrations")) throw new Error("The fenced test backup could not be read.");
  } finally { await rm(backupDirectory, { recursive: true, force: true }); }

  await admin.query(`ALTER DATABASE "${databaseName}" RESET default_transaction_read_only`);
  const reopened = new Client({ connectionString: isolatedUrl.toString() });
  await reopened.connect();
  try {
    if ((await reopened.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only !== "off") throw new Error("The fence reset failed.");
  } finally { await reopened.end(); }

  // Exercise the transaction-preserving recovery path on synthetic data only.
  // A verified physical recount adjusts stock after reopening; it does not
  // restore an older database over the sale and settlement.
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = isolatedUrl.toString();
  const { buildApp } = await import("../src/app.js");
  const { hashPassword } = await import("../src/auth/password.js");
  let app: ReturnType<typeof buildApp> | null = buildApp();
  try {
    await app.ready();
    const activatedAt = new Date(Date.now() - 60_000);
    await app.prisma.cafeSettings.create({ data: { inventoryActivatedAt: activatedAt, inventoryTrackingEpochStartedAt: activatedAt } });
    const username = `fence.recovery.${randomUUID()}`;
    const password = "FenceRehearsal2026";
    await app.prisma.user.create({ data: { username, passwordHash: await hashPassword(password), role: "DEVELOPER" } });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { username, password } });
    if (login.statusCode !== 200) throw new Error("Synthetic recovery login failed.");
    const cookies = Object.fromEntries(login.cookies.map((cookie) => [cookie.name, cookie.value]));
    const category = await app.prisma.category.create({ data: { name: `Fence recovery ${randomUUID()}`, displayOrder: 1 } });
    const product = await app.prisma.product.create({ data: { categoryId: category.id, name: "Fence recovery drink", priceAmount: 10_000, preparationDeadlineMinutes: 1, displayOrder: 1 } });
    const stock = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/stock-items", cookies, payload: { name: `Fence recovery ingredient ${randomUUID()}`, category: "Test", baseUnit: "GRAM", conversions: [] } });
    if (stock.statusCode !== 201) throw new Error("Synthetic recovery ingredient creation failed.");
    const stockId = stock.json().data.id as string;
    const opening = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies, payload: { kind: "OPENING", lines: [{ stockItemId: stockId, observedQuantity: "100", observedValueAmount: 10_000 }], orderItemDecisions: [] } });
    if (opening.statusCode !== 201) throw new Error("Synthetic opening draft failed.");
    const openingPost = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${opening.json().data.id}/post`, cookies, headers: { "idempotency-key": randomUUID() }, payload: { expectedVersion: 1 } });
    if (openingPost.statusCode !== 200) throw new Error("Synthetic opening post failed.");
    const recipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies, payload: { name: `Fence recovery recipe ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1", components: [{ componentKey: "ingredient", sourceKind: "STOCK_ITEM", stockItemId: stockId, quantity: "10", displayOrder: 0 }] } });
    if (recipe.statusCode !== 201) throw new Error("Synthetic recovery recipe failed.");
    const costing = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${product.id}/costing`, cookies, payload: { expectedVersion: 1, mode: "RECIPE", recipeId: recipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [] } });
    if (costing.statusCode !== 200) throw new Error("Synthetic recovery costing failed.");
    const createdOrder = await app.inject({ method: "POST", url: "/api/v1/orders", cookies, headers: { "idempotency-key": randomUUID() }, payload: { channel: "TAKEAWAY", items: [{ productId: product.id, quantity: 1, options: [] }] } });
    if (createdOrder.statusCode !== 201) throw new Error("Synthetic recovery order failed.");
    const order = createdOrder.json().data;
    const settlement = await app.inject({ method: "POST", url: `/api/v1/orders/${order.id}/record-settlement`, cookies, headers: { "idempotency-key": randomUUID() }, payload: { expectedVersion: order.version, allocationMode: "AMOUNT", amount: 10_000, payments: [{ method: "CASH", amount: 10_000 }] } });
    if (settlement.statusCode !== 201) throw new Error("Synthetic recovery settlement failed.");
    if ((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: stockId } })).quantityOnHand.toString() !== "90") throw new Error("Synthetic sale did not deduct the expected stock.");
    await app.close(); app = null;

    await admin.query(`ALTER DATABASE "${databaseName}" SET default_transaction_read_only = on`);
    const fenced = new Client({ connectionString: isolatedUrl.toString() }); await fenced.connect();
    try { if ((await fenced.query("SHOW transaction_read_only")).rows[0]?.transaction_read_only !== "on") throw new Error("Recovery fence was not active."); }
    finally { await fenced.end(); }
    await admin.query(`ALTER DATABASE "${databaseName}" RESET default_transaction_read_only`);

    app = buildApp(); await app.ready();
    const visible = await app.inject({ method: "GET", url: `/api/v1/orders/${order.id}`, cookies });
    if (visible.statusCode !== 200 || visible.json().data.paymentStatus !== "PAID") throw new Error("The intervening order was not preserved after recovery.");
    const recount = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies, payload: { kind: "PHYSICAL", reason: "Synthetic recovery recount", lines: [{ stockItemId: stockId, observedQuantity: "80", observedValueAmount: 8_000 }], orderItemDecisions: [] } });
    if (recount.statusCode !== 201) throw new Error("Synthetic recovery recount draft failed.");
    const recountPost = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${recount.json().data.id}/post`, cookies, headers: { "idempotency-key": randomUUID() }, payload: { expectedVersion: 1 } });
    if (recountPost.statusCode !== 200) throw new Error("Synthetic recovery recount post failed.");
    const savedSettlements = await app.prisma.paymentSettlement.findMany({ where: { orderId: order.id }, include: { payments: true } });
    const balance = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: stockId } });
    if (savedSettlements.length !== 1 || savedSettlements[0]!.totalAmount !== 10_000 || savedSettlements[0]!.payments.length !== 1 || balance.quantityOnHand.toString() !== "80") {
      throw new Error("The recovery recount did not preserve the synthetic settlement and corrected balance.");
    }
  } finally {
    if (app) await app.close();
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
  console.info(`Fence and recovery rehearsal passed: existing sessions required termination, ordinary SQL and Prisma writes were blocked, ${expectedMigrations} migrations applied with the explicit connection option, a backup was readable while fenced, and a synthetic post-cutover sale and payment survived a later fence and verified physical recount.`);
} finally {
  if (created) {
    await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()", [databaseName]);
    await admin.query(`DROP DATABASE "${databaseName}"`);
  }
  await admin.end();
}
