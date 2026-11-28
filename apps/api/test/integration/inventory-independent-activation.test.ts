import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PendingConsumptionsResponseSchema } from "@cafe/contracts";
import { hashPassword } from "../../src/auth/password.js";
import { buildApp } from "../../src/app.js";
import { Prisma } from "../../generated/prisma/client.js";

const app = buildApp();
beforeAll(async () => { await app.ready(); });
afterAll(async () => { await app.close(); });

async function login(role: "MANAGER" | "STAFF" | "DEVELOPER") {
  const username = `independent.${role.toLowerCase()}.${randomUUID()}`;
  await app.prisma.user.create({ data: { username, role, passwordHash: await hashPassword("CafePassword2026") } });
  const response = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { username, password: "CafePassword2026" } });
  expect(response.statusCode, response.body).toBe(200);
  return Object.fromEntries(response.cookies.map((cookie) => [cookie.name, cookie.value]));
}

async function product() {
  const suffix = randomUUID();
  const category = await app.prisma.category.create({ data: { name: `Independent category ${suffix}`, displayOrder: 1 } });
  return app.prisma.product.create({ data: { categoryId: category.id, name: `Independent coffee ${suffix}`, priceAmount: 10_000, preparationDeadlineMinutes: 1, displayOrder: 1 } });
}

async function stock(cookies: Record<string, string>, label: string, baseUnit: "GRAM" | "MILLILITER" | "PIECE" = "GRAM") {
  const response = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/stock-items", cookies, payload: { name: `${label} ${randomUUID()}`, category: "Ingredients", baseUnit, conversions: [] } });
  expect(response.statusCode, response.body).toBe(201);
  return response.json().data;
}

async function activate(cookies: Record<string, string>) {
  const response = await app.inject({ method: "POST", url: "/api/v1/admin/settings/inventory/activate", cookies, payload: {} });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function recipe(manager: Record<string, string>, productId: string, components: Array<{ stockItemId: string; quantity: string }>) {
  const recipeResponse = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
    name: `Independent recipe ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
    components: components.map((component, index) => ({ componentKey: `component-${index}`, sourceKind: "STOCK_ITEM", ...component, displayOrder: index })),
  } });
  expect(recipeResponse.statusCode, recipeResponse.body).toBe(201);
  const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productId}/costing`, cookies: manager, payload: { expectedVersion: 1, mode: "RECIPE", recipeId: recipeResponse.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [] } });
  expect(configured.statusCode, configured.body).toBe(200);
}

async function orderLines(staff: Record<string, string>, items: Array<{ productId: string; quantity?: number }>, key: string) {
  const response = await app.inject({ method: "POST", url: "/api/v1/orders", cookies: staff, headers: { "idempotency-key": key }, payload: { channel: "TAKEAWAY", items: items.map((item) => ({ ...item, quantity: item.quantity ?? 1, options: [] })) } });
  expect(response.statusCode, response.body).toBe(201);
  return response.json().data;
}

async function order(staff: Record<string, string>, productId: string, key: string, quantity = 1) {
  return orderLines(staff, [{ productId, quantity }], key);
}

async function settle(staff: Record<string, string>, current: any, key: string, amount = current.totalAmount) {
  const response = await app.inject({ method: "POST", url: `/api/v1/orders/${current.id}/record-settlement`, cookies: staff, headers: { "idempotency-key": key }, payload: { expectedVersion: current.version, allocationMode: "AMOUNT", amount, payments: [{ method: "CASH", amount }] } });
  expect(response.statusCode, response.body).toBe(201);
  return response.json().data;
}

async function count(manager: Record<string, string>, line: { stockItemId: string; observedQuantity: string; observedValueAmount: number }, options: { kind?: "OPENING" | "PHYSICAL"; orderItemDecisions?: Array<{ orderItemId: string; stockItemId: string; includedInCount: boolean }>; reason?: string } = {}) {
  const created = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: options.kind ?? "OPENING", lines: [line], orderItemDecisions: options.orderItemDecisions ?? [], ...(options.reason ? { reason: options.reason } : {}) } });
  expect(created.statusCode, created.body).toBe(201);
  const posted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${created.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `independent-count-${randomUUID()}` }, payload: { expectedVersion: 1 } });
  expect(posted.statusCode, posted.body).toBe(200);
  return posted.json().data;
}

async function receipt(manager: Record<string, string>, stockItemId: string, quantity: string, receivedAt = new Date().toISOString(), directCostAmount = 1_000) {
  const created = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/purchases", cookies: manager, payload: { receivedAt, lines: [{ stockItemId, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: quantity, directCostAmount }] } });
  expect(created.statusCode, created.body).toBe(201);
  return app.inject({ method: "POST", url: `/api/v1/admin/inventory/purchases/${created.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `independent-receipt-${randomUUID()}` }, payload: { expectedVersion: 1 } });
}

describe("independent ingredient activation and component inventory", () => {
  it("excludes pre-epoch open orders from count review without deducting their later settlements", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Pre-epoch open orders");
    const configured = await product();
    await recipe(manager, configured.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const incomplete = await order(staff, (await product()).id, randomUUID());
    const oldOrder = await order(staff, configured.id, randomUUID());
    const partial = await settle(staff, oldOrder, randomUUID(), 3_000);
    await app.prisma.order.updateMany({ where: { id: { in: [incomplete.id, oldOrder.id] } }, data: { createdAt: new Date(Date.now() - 86_400_000) } });
    await activate(manager);

    const candidates = await app.inject({ method: "GET", url: `/api/v1/admin/inventory/count-candidates?stockItemIds=${beans.id}`, cookies: manager });
    expect(candidates.statusCode, candidates.body).toBe(200);
    expect(candidates.json().data).toEqual({ candidates: [], preEpochOpenOrderCount: 2 });
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    await settle(staff, incomplete, randomUUID());
    await settle(staff, partial, randomUUID(), 7_000);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("100");
    expect(await app.prisma.inventoryMovement.count({ where: { stockItemId: beans.id, kind: "ORDER_CONSUMPTION" } })).toBe(0);

    await order(staff, (await product()).id, randomUUID());
    const blockedCandidates = await app.inject({ method: "GET", url: `/api/v1/admin/inventory/count-candidates?stockItemIds=${beans.id}`, cookies: manager });
    expect(blockedCandidates.statusCode, blockedCandidates.body).toBe(409);
    const blockedCount = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "PHYSICAL", lines: [{ stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 }], orderItemDecisions: [] } });
    expect(blockedCount.statusCode, blockedCount.body).toBe(409);
  }, 20_000);

  it("marks retained counts and movements as legacy without hiding current history", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "History epoch beans");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(Date.now() - 3_600_000));
      await count(manager, { stockItemId: beans.id, observedQuantity: "10", observedValueAmount: 1_000 });
    } finally { vi.useRealTimers(); }
    await app.prisma.legacyInventoryBalance.create({ data: { stockItemId: beans.id, quantityOnHand: "10", carryingValueAmount: 1_000, capturedAt: new Date(Date.now() - 10_000) } });
    await app.prisma.inventoryBalance.update({ where: { stockItemId: beans.id }, data: { trackingStartedAt: null, quantityOnHand: 0, carryingValueAmount: 0 } });
    await count(manager, { stockItemId: beans.id, observedQuantity: "7", observedValueAmount: 700 });
    const counts = await app.inject({ method: "GET", url: "/api/v1/admin/inventory/counts", cookies: manager });
    const movements = await app.inject({ method: "GET", url: `/api/v1/admin/inventory/movements?stockItemId=${beans.id}`, cookies: manager });
    expect(counts.statusCode, counts.body).toBe(200); expect(movements.statusCode, movements.body).toBe(200);
    expect(counts.json().data.counts.map((row: { isLegacy: boolean }) => row.isLegacy).sort()).toEqual([false, true]);
    expect(movements.json().data.movements.map((row: { isLegacy: boolean }) => row.isLegacy).sort()).toEqual([false, true]);
  });

  it("requires a count measured before the archived baseline to be reviewed again", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Pre-reset draft beans");
    const lines = [{ stockItemId: beans.id, observedQuantity: "12", observedValueAmount: 1_200 }];
    const draft = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "OPENING", lines, orderItemDecisions: [] } });
    expect(draft.statusCode, draft.body).toBe(201);
    await app.prisma.inventoryCount.update({ where: { id: draft.json().data.id }, data: { measuredAt: new Date(Date.now() - 60_000) } });
    await app.prisma.legacyInventoryBalance.create({ data: { stockItemId: beans.id, quantityOnHand: "20", carryingValueAmount: 2_000, capturedAt: new Date(Date.now() - 30_000) } });
    const post = (version: number) => app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": randomUUID() }, payload: { expectedVersion: version } });
    const rejected = await post(1);
    expect(rejected.statusCode, rejected.body).toBe(409);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).trackingStartedAt).toBeNull();
    const reviewed = await app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}`, cookies: manager, payload: { expectedVersion: 1, lines, orderItemDecisions: [] } });
    expect(reviewed.statusCode, reviewed.body).toBe(200);
    const accepted = await post(2);
    expect(accepted.statusCode, accepted.body).toBe(200);
  });

  it("does not present a legacy physical count as a current verification after tracking is reset", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Legacy verification beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    await app.prisma.inventoryBalance.update({ where: { stockItemId: beans.id }, data: { trackingStartedAt: null, quantityOnHand: 0, carryingValueAmount: 0 } });
    const response = await app.inject({ method: "GET", url: "/api/v1/admin/inventory/stock-items", cookies: manager });
    expect(response.statusCode, response.body).toBe(200);
    const row = response.json().data.stockItems.find((item: { id: string }) => item.id === beans.id);
    expect(row).toMatchObject({ lastVerifiedCountAt: null, balance: { trackingStartedAt: null, quantityOnHand: null, carryingValueAmount: null } });
    await count(manager, { stockItemId: beans.id, observedQuantity: "75", observedValueAmount: 7_500 });
    const after = await app.inject({ method: "GET", url: "/api/v1/admin/inventory/stock-items", cookies: manager });
    const current = after.json().data.stockItems.find((item: { id: string }) => item.id === beans.id);
    expect(current.lastVerifiedCountAt).toBe(current.balance.trackingStartedAt);
    expect(await app.prisma.inventoryMovement.count({ where: { stockItemId: beans.id, kind: "OPENING_COUNT" } })).toBe(2);
  });

  it("allows only one concurrent opening count for an uninitialized ingredient", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Concurrent opening beans");
    await activate(manager);
    const createDraft = () => app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "OPENING", lines: [{ stockItemId: beans.id, observedQuantity: "10", observedValueAmount: 1_000 }], orderItemDecisions: [] } });
    const first = await createDraft(); const second = await createDraft();
    expect(first.statusCode, first.body).toBe(201); expect(second.statusCode, second.body).toBe(201);
    const post = (id: string) => app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${id}/post`, cookies: manager, headers: { "idempotency-key": randomUUID() }, payload: { expectedVersion: 1 } });
    const outcomes = await Promise.all([post(first.json().data.id), post(second.json().data.id)]);
    expect(outcomes.map((result) => result.statusCode).sort()).toEqual([200, 409]);
    expect(await app.prisma.inventoryMovement.count({ where: { stockItemId: beans.id, kind: "OPENING_COUNT" } })).toBe(1);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("10");
  });

  it("does not present combined legacy and current sales as a single gross margin", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Mixed epoch reporting beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);

    const legacyOrder = await order(staff, productRow.id, `mixed-epoch-legacy-${randomUUID()}`);
    await settle(staff, legacyOrder, `mixed-epoch-legacy-payment-${randomUUID()}`);
    await app.prisma.orderConsumption.updateMany({ where: { orderId: legacyOrder.id }, data: { isLegacy: true } });
    const currentOrder = await order(staff, productRow.id, `mixed-epoch-current-${randomUUID()}`);
    await settle(staff, currentOrder, `mixed-epoch-current-payment-${randomUUID()}`);

    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${date}&toDate=${date}`, cookies: manager });
    expect(report.statusCode, report.body).toBe(200);
    expect(report.json().data.inventoryCoverage).toMatchObject({ mixedLegacyAndCurrentCosts: true, legacyOrderItemCount: 1 });
    expect(report.json().data.totals).toMatchObject({ netSalesAmount: 20_000, theoreticalCogsAmount: null, grossProfitAmount: null, grossMarginPercent: null });
    expect(report.json().data.products[0]).toMatchObject({ netSalesAmount: 20_000, theoreticalCogsAmount: null, grossProfitAmount: null, grossMarginPercent: null });
    expect(report.json().data.daily[0]).toMatchObject({ netSalesAmount: 20_000, theoreticalCogsAmount: null, grossProfitAmount: null, grossMarginPercent: null });
    const yesterday = new Date(Date.now() - 86_400_000);
    await app.prisma.orderConsumption.updateMany({ where: { orderId: legacyOrder.id }, data: { recognizedAt: yesterday } });
    const oldDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(yesterday);
    const multiDay = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${oldDate}&toDate=${date}`, cookies: manager });
    expect(multiDay.statusCode, multiDay.body).toBe(200);
    expect(multiDay.json().data.daily.find((day: { date: string }) => day.date === oldDate)).toMatchObject({ netSalesAmount: 10_000, grossProfitAmount: null, grossMarginPercent: null });
    expect(multiDay.json().data.daily.find((day: { date: string }) => day.date === date)).toMatchObject({ netSalesAmount: 10_000, grossProfitAmount: 9_000, grossMarginPercent: "90.00" });
  }, 15_000);

  it("creates unknown balances and activates one ingredient with its own opening count, including an explicit zero", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Independent beans");
    const milk = await stock(manager, "Independent milk");
    expect(beans.balance).toMatchObject({ quantityOnHand: null, carryingValueAmount: null, trackingStartedAt: null });
    expect(milk.balance).toMatchObject({ quantityOnHand: null, carryingValueAmount: null, trackingStartedAt: null });

    const epoch = await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 20_000 });
    const afterBeans = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } });
    const stillUnknownMilk = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } });
    expect(afterBeans.quantityOnHand.toString()).toBe("100");
    expect(afterBeans.trackingStartedAt).not.toBeNull();
    expect(stillUnknownMilk.trackingStartedAt).toBeNull();

    await count(manager, { stockItemId: milk.id, observedQuantity: "0", observedValueAmount: 0 });
    const initializedMilk = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } });
    expect(initializedMilk.quantityOnHand.toString()).toBe("0");
    expect(initializedMilk.trackingStartedAt).not.toBeNull();
    expect(await app.prisma.inventoryMovement.count({ where: { stockItemId: milk.id, kind: "OPENING_COUNT" } })).toBe(0);
    const settings = await app.prisma.cafeSettings.findUniqueOrThrow({ where: { singletonKey: true } });
    expect(settings.inventoryTrackingEpochStartedAt?.toISOString()).toBe(epoch.inventoryActivatedAt);
    expect(settings.inventoryActivatedAt?.toISOString()).toBe(epoch.inventoryActivatedAt);
  });

  it("deducts tracked recipe components independently and never retries a pre-tracking component after receipt or count", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Independent tracked beans");
    const milk = await stock(manager, "Independent unknown milk");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }, { stockItemId: milk.id, quantity: "50" }]);
    const created = await order(staff, productRow.id, `independent-component-order-${randomUUID()}`);
    await settle(staff, created, `independent-component-payment-${randomUUID()}`);

    const consumption = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: { orderBy: { stockItemId: "asc" } } } });
    const components = new Map(consumption.components.map((component) => [component.stockItemId, component]));
    expect(components.get(beans.id)).toMatchObject({ requiredQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, outstandingQuantity: { toString: expect.any(Function) }, status: "POSTED" });
    expect(components.get(beans.id)?.deductedQuantity.toString()).toBe("10");
    expect(components.get(milk.id)?.status).toBe("PRE_TRACKING");
    expect(components.get(milk.id)?.preTrackingQuantity.toString()).toBe("50");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).trackingStartedAt).toBeNull();

    const purchase = await receipt(manager, milk.id, "200");
    expect(purchase.statusCode, purchase.body).toBe(200);
    expect(purchase.json().data.lines[0].inventoryOutcome).toBe("UNTRACKED");
    await count(manager, { stockItemId: milk.id, observedQuantity: "150", observedValueAmount: 1_000 });
    const afterCount = await app.prisma.orderConsumptionComponent.findUniqueOrThrow({ where: { id: components.get(milk.id)!.id } });
    expect(afterCount).toMatchObject({ status: "PRE_TRACKING", preTrackingQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, outstandingQuantity: { toString: expect.any(Function) } });
    expect(afterCount.preTrackingQuantity.toString()).toBe("50");
    expect(afterCount.deductedQuantity.toString()).toBe("0");
    expect(afterCount.outstandingQuantity.toString()).toBe("0");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: consumption.id, stockItemId: milk.id, kind: "ORDER_CONSUMPTION" } })).toBe(0);
    const reportDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${reportDate}&toDate=${reportDate}`, cookies: manager });
    expect(report.statusCode, report.body).toBe(200);
    expect(report.json().data.inventoryCoverage.preTrackingComponentCount).toBeGreaterThanOrEqual(1);
  });

  it("matches the staged milk and coffee counts without deducting coffee sold before its count", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Staged milk", "MILLILITER");
    const coffee = await stock(manager, "Staged coffee", "GRAM");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "20000", observedValueAmount: 200_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: milk.id, quantity: "200" }, { stockItemId: coffee.id, quantity: "18" }]);

    const firstTen = await order(staff, productRow.id, `staged-milk-first-${randomUUID()}`, 10);
    await settle(staff, firstTen, `staged-milk-first-paid-${randomUUID()}`);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("18000");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: coffee.id } })).trackingStartedAt).toBeNull();

    await count(manager, { stockItemId: coffee.id, observedQuantity: "5000", observedValueAmount: 100_000 });
    const nextFifteen = await order(staff, productRow.id, `staged-milk-next-${randomUUID()}`, 15);
    await settle(staff, nextFifteen, `staged-milk-next-paid-${randomUUID()}`);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("15000");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: coffee.id } })).quantityOnHand.toString()).toBe("4730");
  });

  it("reuses prior physical consumption and its frozen COGS on repayment", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Repayment beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(Date.now() + 86_400_000));
      const managerSaleDay = await login("DEVELOPER");
      const staffSaleDay = await login("STAFF");
      const created = await order(staffSaleDay, productRow.id, `repayment-cycle-order-${randomUUID()}`);
      const paid = await settle(staffSaleDay, created, `repayment-cycle-first-${randomUUID()}`);
      const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0].id}/reverse`, cookies: managerSaleDay, payload: { expectedVersion: paid.version, reason: "پرداخت برگشت خورد" } });
      expect(reversed.statusCode, reversed.body).toBe(200);
      expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
      vi.setSystemTime(new Date(Date.now() + 86_400_000));
      const managerLater = await login("DEVELOPER");
      const staffLater = await login("STAFF");
      await receipt(managerLater, beans.id, "100", new Date().toISOString(), 3_000);
      const repayment = await settle(staffLater, reversed.json().data, `repayment-cycle-second-${randomUUID()}`);
      const consumptions = await app.prisma.orderConsumption.findMany({ where: { orderId: created.id }, orderBy: { cycleNumber: "asc" }, include: { components: true } });
      expect(consumptions).toHaveLength(2);
      expect(consumptions[1]!.components[0]).toMatchObject({ status: "REUSED_PRIOR_CYCLE", reusedPriorCycleQuantity: { toString: expect.any(Function) } });
      expect(consumptions[1]!.components[0]!.reusedPriorCycleQuantity.toString()).toBe("10");
      expect(consumptions[1]!.components[0]!.reusedFromComponentId).toBe(consumptions[0]!.components[0]!.id);
      expect(await app.prisma.inventoryMovement.count({ where: { stockItemId: beans.id, kind: "ORDER_CONSUMPTION" } })).toBe(1);
      expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("190");

      const reportDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${reportDate}&toDate=${reportDate}`, cookies: managerLater });
      expect(report.statusCode, report.body).toBe(200);
      expect(report.json().data.totals).toMatchObject({ netSalesAmount: repayment.totalAmount, theoreticalCogsAmount: 1_000 });
      expect(report.json().data.products).toHaveLength(1);
      expect(report.json().data.inventoryConsumption.amount).toBe(0);
      expect(report.json().data.inventoryConsumption.varianceAmount).toBeNull();
      const originalSaleDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(consumptions[0]!.recognizedAt);
      const originalDayReport = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${originalSaleDate}&toDate=${originalSaleDate}`, cookies: managerLater });
      expect(originalDayReport.statusCode, originalDayReport.body).toBe(200);
      expect(originalDayReport.json().data.inventoryConsumption.amount).toBe(1_000);
      expect(originalDayReport.json().data.inventoryConsumption.varianceAmount).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports only the newest consumption cycle after an earlier installment is reversed and repaid", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Repayment installment beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const created = await order(staff, productRow.id, `repayment-installment-order-${randomUUID()}`);
    const first = await settle(staff, created, `repayment-installment-first-${randomUUID()}`, 3_000);
    const closed = await settle(staff, first, `repayment-installment-closing-${randomUUID()}`, 7_000);
    const firstSettlementId = closed.settlements[0]!.id as string;
    const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${firstSettlementId}/reverse`, cookies: manager, payload: { expectedVersion: closed.version, reason: "Correct an earlier installment" } });
    expect(reversed.statusCode, reversed.body).toBe(200);
    expect(reversed.json().data.paymentStatus).toBe("PARTIALLY_PAID");
    const repaid = await settle(staff, reversed.json().data, `repayment-installment-repay-${randomUUID()}`, 3_000);

    const cycles = await app.prisma.orderConsumption.findMany({ where: { orderId: created.id }, orderBy: { cycleNumber: "asc" } });
    expect(cycles).toHaveLength(2);
    const reportDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${reportDate}&toDate=${reportDate}`, cookies: manager });
    expect(report.statusCode, report.body).toBe(200);
    expect(report.json().data.totals).toMatchObject({ netSalesAmount: repaid.totalAmount, theoreticalCogsAmount: 1_000 });
    expect(report.json().data.products).toHaveLength(1);
  });

  it("keeps consumed order lines immutable and charges new units through a separate line on repayment", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Repayment added-unit beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const created = await order(staff, productRow.id, `repayment-added-unit-order-${randomUUID()}`);
    const paid = await settle(staff, created, `repayment-added-unit-first-${randomUUID()}`);
    const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0]!.id}/reverse`, cookies: manager, payload: { expectedVersion: paid.version, reason: "Correct consumed sale" } });
    expect(reversed.statusCode, reversed.body).toBe(200);

    const changedExistingLine = await app.inject({ method: "PATCH", url: `/api/v1/orders/${created.id}`, cookies: staff, payload: { expectedVersion: reversed.json().data.version, itemUpdates: [{ orderItemId: created.items[0].id, quantity: 2 }] } });
    expect(changedExistingLine.statusCode, changedExistingLine.body).toBe(409);
    expect(changedExistingLine.json().error.message).toContain("Add extra units as a separate order line");
    const added = await app.inject({ method: "PATCH", url: `/api/v1/orders/${created.id}`, cookies: staff, payload: { expectedVersion: reversed.json().data.version, addItems: [{ productId: productRow.id, quantity: 1, options: [] }] } });
    expect(added.statusCode, added.body).toBe(200);
    expect(added.json().data.items).toHaveLength(2);
    const repaid = await settle(staff, added.json().data, `repayment-added-unit-second-${randomUUID()}`);

    const balance = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } });
    expect(balance.quantityOnHand.toString()).toBe("80");
    const consumedQuantity = await app.prisma.inventoryMovement.aggregate({ where: { stockItemId: beans.id, kind: "ORDER_CONSUMPTION" }, _sum: { quantityDelta: true } });
    expect(consumedQuantity._sum.quantityDelta?.toString()).toBe("-20");
    const reportDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${reportDate}&toDate=${reportDate}`, cookies: manager });
    expect(report.statusCode, report.body).toBe(200);
    expect(report.json().data.totals).toMatchObject({ netSalesAmount: repaid.totalAmount, theoreticalCogsAmount: 2_000 });
    expect(report.json().data.products).toHaveLength(1);
  });

  it("returns a contract-valid pending row when repayment reuses old consumption and leaves a new shortage", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Mixed repayment pending beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const created = await order(staff, productRow.id, `mixed-repayment-order-${randomUUID()}`);
    const paid = await settle(staff, created, `mixed-repayment-first-${randomUUID()}`);
    const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0]!.id}/reverse`, cookies: manager, payload: { expectedVersion: paid.version, reason: "Retry with added units" } });
    expect(reversed.statusCode, reversed.body).toBe(200);
    const added = await app.inject({ method: "PATCH", url: `/api/v1/orders/${created.id}`, cookies: staff, payload: { expectedVersion: reversed.json().data.version, addItems: [{ productId: productRow.id, quantity: 10, options: [] }] } });
    expect(added.statusCode, added.body).toBe(200);
    await settle(staff, added.json().data, `mixed-repayment-second-${randomUUID()}`);

    const response = await app.inject({ method: "GET", url: "/api/v1/admin/inventory/pending-consumption?limit=50", cookies: manager });
    expect(response.statusCode, response.body).toBe(200);
    const parsed = PendingConsumptionsResponseSchema.parse(response.json());
    const repayment = parsed.data.consumptions.find((entry) => entry.orderId === created.id);
    expect(repayment).toBeDefined();
    expect(repayment!.components.map((component) => component.status)).toContain("REUSED_PRIOR_CYCLE");
    expect(repayment!.components.map((component) => component.status)).toContain("PARTIALLY_POSTED");
  });

  it("keeps an untracked stock item's base unit stable after direct and JSON costing references", async () => {
    const manager = await login("DEVELOPER");
    const purchased = await stock(manager, "Referenced purchased base unit");
    const alongside = await stock(manager, "Referenced alongside base unit");
    const packaging = await stock(manager, "Referenced packaging base unit");
    const productRow = await product();
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1,
      mode: "PURCHASED_ITEM",
      purchasedStockItemId: purchased.id,
      purchasedQuantity: "10",
      servedAlongside: [{ sourceKind: "STOCK_ITEM", stockItemId: alongside.id, quantity: "2" }],
      takeawayPackaging: [{ stockItemId: packaging.id, quantity: "1", mode: "PER_UNIT" }],
      optionRules: [],
      combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);

    for (const stockItem of [purchased, alongside, packaging]) {
      const changed = await app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/stock-items/${stockItem.id}`, cookies: manager, payload: { expectedVersion: stockItem.version, baseUnit: "MILLILITER" } });
      expect(changed.statusCode, changed.body).toBe(409);
    }
  });

  it("keeps the base unit stable while an open order retains a costing snapshot after reconfiguration", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const formerIngredient = await stock(manager, "Open snapshot former ingredient");
    const replacementIngredient = await stock(manager, "Open snapshot replacement ingredient");
    const productRow = await product();
    const firstConfiguration = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "PURCHASED_ITEM", purchasedStockItemId: formerIngredient.id, purchasedQuantity: "10", optionRules: [], combinations: [],
    } });
    expect(firstConfiguration.statusCode, firstConfiguration.body).toBe(200);
    const openOrder = await order(staff, productRow.id, `open-snapshot-base-unit-${randomUUID()}`);
    const secondConfiguration = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "PURCHASED_ITEM", purchasedStockItemId: replacementIngredient.id, purchasedQuantity: "10", optionRules: [], combinations: [],
    } });
    expect(secondConfiguration.statusCode, secondConfiguration.body).toBe(200);

    const changed = await app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/stock-items/${formerIngredient.id}`, cookies: manager, payload: { expectedVersion: formerIngredient.version, baseUnit: "MILLILITER" } });
    expect(openOrder.state).toBe("OPEN");
    expect(changed.statusCode, changed.body).toBe(409);
  });

  it("rechecks draft count references after a base-unit edit waits behind count review", async () => {
    const manager = await login("DEVELOPER");
    const stockItem = await stock(manager, "Count race base unit");
    const placeholder = await stock(manager, "Count race placeholder");
    const draft = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "OPENING", lines: [{ stockItemId: placeholder.id, observedQuantity: "0", observedValueAmount: 0 }], orderItemDecisions: [] } });
    expect(draft.statusCode, draft.body).toBe(201);

    let enteredStockLock!: () => void;
    let releaseStockLock!: () => void;
    const stockLockEntered = new Promise<void>((resolve) => { enteredStockLock = resolve; });
    const stockLockMayFinish = new Promise<void>((resolve) => { releaseStockLock = resolve; });
    let holderPid = 0;
    const stockLockHolder = app.prisma.$transaction(async (tx) => {
      const backend = await tx.$queryRaw<Array<{ pid: number }>>(Prisma.sql`SELECT pg_backend_pid() AS pid`);
      holderPid = backend[0]!.pid;
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`inventory:${stockItem.id}`}::text))`);
      enteredStockLock();
      await stockLockMayFinish;
    });
    let released = false;
    const release = () => { if (!released) { released = true; releaseStockLock(); } };
    await stockLockEntered;
    let countUpdateFinished = false;
    let unitUpdateFinished = false;
    const countUpdate = app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}`, cookies: manager, payload: { expectedVersion: 1, lines: [{ stockItemId: stockItem.id, observedQuantity: "0", observedValueAmount: 0 }], orderItemDecisions: [] } }).then((response) => { countUpdateFinished = true; return response; });
    let unitUpdate: Promise<{ statusCode: number; body: string }> | undefined;
    try {
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ waiting: boolean }>>(Prisma.sql`SELECT EXISTS (SELECT 1 FROM pg_locks AS waiting WHERE waiting.locktype = 'advisory' AND waiting.granted = false AND ${holderPid} = ANY(pg_blocking_pids(waiting.pid))) AS waiting`);
        return rows[0]?.waiting ?? false;
      }, { timeout: 2_000, interval: 10 }).toBe(true);
      unitUpdate = app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/stock-items/${stockItem.id}`, cookies: manager, payload: { expectedVersion: stockItem.version, baseUnit: "MILLILITER" } }).then((response) => { unitUpdateFinished = true; return response; });
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ waiting: number }>>(Prisma.sql`SELECT count(*)::int AS waiting FROM pg_locks WHERE locktype = 'advisory' AND granted = false`);
        return rows[0]?.waiting ?? 0;
      }, { timeout: 2_000, interval: 10 }).toBeGreaterThanOrEqual(2);
      expect(countUpdateFinished).toBe(false);
      expect(unitUpdateFinished).toBe(false);
    } finally {
      release();
    }
    await stockLockHolder;
    const [countResponse, unitResponse] = await Promise.all([countUpdate, unitUpdate]);
    expect(countResponse.statusCode, countResponse.body).toBe(200);
    expect(unitResponse?.statusCode, unitResponse?.body).toBe(409);
  });

  it("does not backfill a pending order after its reversal wins the order lock", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Reversal backfill lock beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    const created = await order(staff, productRow.id, `backfill-reversal-${randomUUID()}`);
    const paid = await settle(staff, created, `backfill-reversal-paid-${randomUUID()}`);
    expect(await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } })).toMatchObject({ isComplete: false });
    expect(await app.prisma.orderConsumptionComponent.count({ where: { orderConsumption: { orderId: created.id } } })).toBe(0);

    let releaseRowLock!: () => void;
    const rowLockMayFinish = new Promise<void>((resolve) => { releaseRowLock = resolve; });
    let rowLockPid = 0;
    const rowLockHolder = app.prisma.$transaction(async (tx) => {
      const backend = await tx.$queryRaw<Array<{ pid: number }>>(Prisma.sql`SELECT pg_backend_pid() AS pid`);
      rowLockPid = backend[0]!.pid;
      await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${created.id} FOR UPDATE`);
      await rowLockMayFinish;
    }, { timeout: 15_000 });
    let released = false;
    const release = () => { if (!released) { released = true; releaseRowLock(); } };
    let reversed: Promise<{ statusCode: number; body: string }> | undefined;
    let configured: Promise<{ statusCode: number; body: string }> | undefined;
    try {
      await expect.poll(async () => rowLockPid, { timeout: 2_000, interval: 10 }).toBeGreaterThan(0);
      reversed = app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0]!.id}/reverse`, cookies: manager, payload: { expectedVersion: paid.version, reason: "Forced inventory backfill overlap" } });
      const orderLockKey = `order:${created.id}`;
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ held: boolean }>>(Prisma.sql`
          SELECT EXISTS (
            SELECT 1 FROM pg_locks
            WHERE locktype = 'advisory' AND granted AND pid <> ${rowLockPid}
              AND classid::bigint = ((hashtext(${orderLockKey}::text)::bigint >> 32) & 4294967295) AND objsubid = 1
              AND objid::bigint = (hashtext(${orderLockKey}::text)::bigint & 4294967295)
          ) AS held
        `);
        return rows[0]?.held ?? false;
      }, { timeout: 2_000, interval: 10 }).toBe(true);

      const recipeResponse = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
        name: `Reversal backfill recipe ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
        components: [{ componentKey: "beans", sourceKind: "STOCK_ITEM", stockItemId: beans.id, quantity: "10", displayOrder: 0 }],
      } });
      expect(recipeResponse.statusCode, recipeResponse.body).toBe(201);
      configured = app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
        expectedVersion: 1, mode: "RECIPE", recipeId: recipeResponse.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
      } });
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ waiting: boolean }>>(Prisma.sql`
          SELECT EXISTS (
            SELECT 1 FROM pg_locks
            WHERE locktype = 'advisory' AND NOT granted
              AND classid::bigint = ((hashtext(${orderLockKey}::text)::bigint >> 32) & 4294967295) AND objsubid = 1
              AND objid::bigint = (hashtext(${orderLockKey}::text)::bigint & 4294967295)
          ) AS waiting
        `);
        return rows[0]?.waiting ?? false;
      }, { timeout: 2_000, interval: 10 }).toBe(true);
    } finally {
      release();
    }
    await rowLockHolder;
    const [reversalResponse, costingResponse] = await Promise.all([reversed!, configured!]);
    expect(reversalResponse.statusCode, reversalResponse.body).toBe(200);
    expect(costingResponse.statusCode, costingResponse.body).toBe(200);
    expect((await app.prisma.order.findUniqueOrThrow({ where: { id: created.id } })).paymentStatus).toBe("UNPAID");
    expect(await app.prisma.orderConsumptionComponent.count({ where: { orderConsumption: { orderId: created.id } } })).toBe(0);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("100");
  });

  it("retries costing backfill when checkout becomes pending while the update waits for its product lock", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Checkout backfill overlap beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    const created = await order(staff, productRow.id, `checkout-costing-overlap-${randomUUID()}`);
    expect((await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } })).isComplete).toBe(false);
    const recipeResponse = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout overlap recipe ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "beans", sourceKind: "STOCK_ITEM", stockItemId: beans.id, quantity: "10", displayOrder: 0 }],
    } });
    expect(recipeResponse.statusCode, recipeResponse.body).toBe(201);

    let releaseProductLock!: () => void;
    const productLockMayFinish = new Promise<void>((resolve) => { releaseProductLock = resolve; });
    let productLockPid = 0;
    const productLockKey = `product-costing:${productRow.id}`;
    const productLockHolder = app.prisma.$transaction(async (tx) => {
      const backend = await tx.$queryRaw<Array<{ pid: number }>>(Prisma.sql`SELECT pg_backend_pid() AS pid`);
      productLockPid = backend[0]!.pid;
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${productLockKey}::text))`);
      await productLockMayFinish;
    }, { timeout: 15_000 });
    let released = false;
    const release = () => { if (!released) { released = true; releaseProductLock(); } };
    let configured: Promise<{ statusCode: number; body: string }> | undefined;
    let settled: Promise<any> | undefined;
    try {
      await expect.poll(async () => productLockPid, { timeout: 2_000, interval: 10 }).toBeGreaterThan(0);
      configured = app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
        expectedVersion: 1, mode: "RECIPE", recipeId: recipeResponse.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
      } });
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ waiters: number }>>(Prisma.sql`
          SELECT count(*)::int AS waiters FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1
            AND classid::bigint = ((hashtext(${productLockKey}::text)::bigint >> 32) & 4294967295)
            AND objid::bigint = (hashtext(${productLockKey}::text)::bigint & 4294967295)
        `);
        return rows[0]?.waiters ?? 0;
      }, { timeout: 2_000, interval: 10 }).toBe(1);

      settled = settle(staff, created, `checkout-costing-overlap-paid-${randomUUID()}`);
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ waiters: number }>>(Prisma.sql`
          SELECT count(*)::int AS waiters FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1
            AND classid::bigint = ((hashtext(${productLockKey}::text)::bigint >> 32) & 4294967295)
            AND objid::bigint = (hashtext(${productLockKey}::text)::bigint & 4294967295)
        `);
        return rows[0]?.waiters ?? 0;
      }, { timeout: 2_000, interval: 10 }).toBeGreaterThanOrEqual(2);
    } finally {
      release();
    }
    await productLockHolder;
    const [configuredResponse, settledOrder] = await Promise.all([configured!, settled!]);
    expect(configuredResponse.statusCode, configuredResponse.body).toBe(200);
    expect(settledOrder.paymentStatus).toBe("PAID");
    const snapshot = await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } });
    expect(snapshot.isComplete).toBe(true);
    const consumption = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true } });
    expect(consumption.components).toHaveLength(1);
    expect(consumption.components[0]).toMatchObject({ stockItemId: beans.id, status: "POSTED" });
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
  });

  it("preserves known ingredient quantities when checkout fills an incomplete saved snapshot", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Checkout partial snapshot milk");
    const coffee = await stock(manager, "Checkout partial snapshot coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout unresolved nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "5", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const incompleteRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout partial outer ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "nested", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(incompleteRecipe.statusCode, incompleteRecipe.body).toBe(201);
    const configuredIncomplete = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: incompleteRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configuredIncomplete.statusCode, configuredIncomplete.body).toBe(200);
    const archivedNested = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archivedNested.statusCode, archivedNested.body).toBe(200);
    const created = await order(staff, productRow.id, `checkout-partial-snapshot-${randomUUID()}`);
    const before = await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } });
    expect(before.isComplete).toBe(false);
    expect((before.snapshot as any).components.map((component: any) => component.stockItemId)).toContain(milk.id);
    expect((before.snapshot as any).components.map((component: any) => component.stockItemId)).not.toContain(coffee.id);

    const replacementRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout partial replacement ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "8", displayOrder: 0 },
        { componentKey: "extra-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 1 },
      ],
    } });
    expect(replacementRecipe.statusCode, replacementRecipe.body).toBe(201);
    const updatedCosting = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: replacementRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(updatedCosting.statusCode, updatedCosting.body).toBe(200);

    const paid = await settle(staff, created, `checkout-partial-snapshot-paid-${randomUUID()}`);
    expect(paid.paymentStatus).toBe("PAID");
    const consumption = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true } });
    const components = new Map(consumption.components.map((component) => [component.stockItemId, component]));
    expect(components.get(milk.id)?.requiredQuantity.toString()).toBe("15");
    expect(components.get(milk.id)?.deductedQuantity.toString()).toBe("15");
    expect(components.get(milk.id)?.status).toBe("POSTED");
    expect(components.get(coffee.id)?.requiredQuantity.toString()).toBe("8");
    expect(components.get(coffee.id)?.status).toBe("PRE_TRACKING");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("85");
  });

  it("preserves a saved ingredient quantity when checkout repairs that same recipe row in place", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Checkout same-key milk");
    const coffee = await stock(manager, "Checkout same-key coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    await count(manager, { stockItemId: coffee.id, observedQuantity: "100", observedValueAmount: 5_000 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout same-key nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "1", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const incompleteRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout same-key incomplete ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "missing-coffee", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(incompleteRecipe.statusCode, incompleteRecipe.body).toBe(201);
    const configuredIncomplete = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: incompleteRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configuredIncomplete.statusCode, configuredIncomplete.body).toBe(200);
    const archivedNested = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archivedNested.statusCode, archivedNested.body).toBe(200);
    const created = await order(staff, productRow.id, `checkout-same-key-${randomUUID()}`);
    const saved = await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } });
    expect((saved.snapshot as any).components[0]).toMatchObject({ stockItemId: milk.id, quantity: "10" });

    const repairedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Checkout same-key repaired ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 0 },
        { componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "8", displayOrder: 1 },
      ],
    } });
    expect(repairedRecipe.statusCode, repairedRecipe.body).toBe(201);
    const updatedCosting = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: repairedRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(updatedCosting.statusCode, updatedCosting.body).toBe(200);

    await settle(staff, created, `checkout-same-key-paid-${randomUUID()}`);
    const consumption = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true, items: true } });
    const components = new Map(consumption.components.map((component) => [component.stockItemId, component]));
    expect(components.get(milk.id)?.requiredQuantity.toString()).toBe("10");
    expect(components.get(milk.id)?.deductedQuantity.toString()).toBe("10");
    expect(components.get(coffee.id)?.requiredQuantity.toString()).toBe("8");
    expect(components.get(coffee.id)?.deductedQuantity.toString()).toBe("8");
    expect(consumption.items[0]).toMatchObject({ isCostComplete: true, knownCogsAmount: 1_400n });
    expect(consumption.status).toBe("POSTED");
  });

  it("adds a repaired same-stock recipe source to an already paid pending consumption", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Backfill same-stock milk");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Backfill same-stock nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "nested-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const incompleteRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Backfill same-stock outer ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "nested", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(incompleteRecipe.statusCode, incompleteRecipe.body).toBe(201);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: incompleteRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);
    const archived = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archived.statusCode, archived.body).toBe(200);

    const created = await order(staff, productRow.id, `backfill-same-stock-${randomUUID()}`);
    const paid = await settle(staff, created, `backfill-same-stock-paid-${randomUUID()}`);
    const firstCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true, items: true } });
    expect(firstCycle.components[0]?.requiredQuantity.toString()).toBe("10");
    expect(firstCycle.components[0]?.deductedQuantity.toString()).toBe("10");
    expect(firstCycle.status).toBe("PARTIALLY_POSTED");
    expect(paid.paymentStatus).toBe("PAID");

    const repairedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Backfill same-stock repaired ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "repaired-nested-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 1 },
      ],
    } });
    expect(repairedRecipe.statusCode, repairedRecipe.body).toBe(201);
    const repaired = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: repairedRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(repaired.statusCode, repaired.body).toBe(200);

    const finalCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true, items: true } });
    expect(finalCycle.status).toBe("POSTED");
    expect(finalCycle.components).toHaveLength(1);
    expect(finalCycle.components[0]).toMatchObject({ requiredQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, outstandingQuantity: { toString: expect.any(Function) }, status: "POSTED" });
    expect(finalCycle.components[0]?.requiredQuantity.toString()).toBe("15");
    expect(finalCycle.components[0]?.deductedQuantity.toString()).toBe("15");
    expect(finalCycle.items[0]).toMatchObject({ isCostComplete: true, theoreticalCogsAmount: 1_500n, knownCogsAmount: 1_500n });
    expect((finalCycle.items[0]?.costSnapshot as any).components[0]).toMatchObject({ stockItemId: milk.id, quantity: "15", sourceComponents: expect.arrayContaining([expect.objectContaining({ sourceKey: "milk", quantity: "10" }), expect.objectContaining({ sourceKey: "repaired-nested-milk", quantity: "5" })]) });
    const costingAudit = await app.prisma.auditLog.findFirstOrThrow({ where: { operation: "UPDATE_PRODUCT_COSTING", entityId: productRow.id }, orderBy: { occurredAt: "desc" } });
    expect(costingAudit.afterSnapshot).toMatchObject({ pendingOrderItemsResolved: 1, pendingOrdersPosted: 1 });
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("85");
  });

  it("lets a newly resolved paid line consume stock already deducted by a sibling line in the same cycle", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Sibling-line backfill milk");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const unresolvedProduct = await product();
    const resolvedProduct = await product();
    await recipe(manager, resolvedProduct.id, [{ stockItemId: milk.id, quantity: "10" }]);

    const created = await orderLines(staff, [{ productId: unresolvedProduct.id }, { productId: resolvedProduct.id }], `sibling-line-backfill-${randomUUID()}`);
    await settle(staff, created, `sibling-line-backfill-paid-${randomUUID()}`);
    const firstCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true } });
    expect(firstCycle.components).toHaveLength(1);
    expect(firstCycle.components[0]).toMatchObject({ stockItemId: milk.id, requiredQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, status: "POSTED" });
    expect(firstCycle.components[0]!.deductedQuantity.toString()).toBe("10");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("90");

    await recipe(manager, unresolvedProduct.id, [{ stockItemId: milk.id, quantity: "5" }]);
    const finalCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { items: true, components: true } });
    const lineComponents = new Map(finalCycle.components.map((component) => [component.orderItemId, component]));
    const resolvedLine = created.items.find((item: any) => item.productId === unresolvedProduct.id);
    const previouslyResolvedLine = created.items.find((item: any) => item.productId === resolvedProduct.id);
    expect(resolvedLine).toBeDefined();
    expect(previouslyResolvedLine).toBeDefined();
    expect(lineComponents.get(resolvedLine.id)).toMatchObject({ requiredQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, status: "POSTED" });
    expect(lineComponents.get(resolvedLine.id)!.requiredQuantity.toString()).toBe("5");
    expect(lineComponents.get(resolvedLine.id)!.deductedQuantity.toString()).toBe("5");
    expect(lineComponents.get(previouslyResolvedLine.id)!.deductedQuantity.toString()).toBe("10");
    expect(finalCycle.status).toBe("POSTED");
    expect(finalCycle.items.find((item) => item.orderItemId === resolvedLine.id)).toMatchObject({ isCostComplete: true, knownCogsAmount: 500n });
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("85");
  });

  it("keeps direct and nested recipe component paths distinct when a key contains a slash", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Slash-key provenance milk");
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Slash-key nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const outerRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Slash-key outer ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "nested/milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "nested", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(outerRecipe.statusCode, outerRecipe.body).toBe(201);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: outerRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);
    const created = await order(staff, productRow.id, `slash-key-provenance-${randomUUID()}`);
    const snapshot = await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } });
    const component = (snapshot.snapshot as any).components[0];
    expect(component.quantity).toBe("15");
    expect(component.sourceComponents).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceKey: "nested%2Fmilk", quantity: "10" }),
      expect.objectContaining({ sourceKey: "nested/milk", quantity: "5" }),
    ]));
  });

  it("uses the exact frozen unit rate when a sub-Toman component is repaired after a later receipt", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Fractional frozen rate milk");
    const coffee = await stock(manager, "Fractional frozen rate unresolved coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "1000", observedValueAmount: 490 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Fractional frozen rate nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "1", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const incompleteRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Fractional frozen rate incomplete ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "1", displayOrder: 0 },
        { componentKey: "missing-coffee", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(incompleteRecipe.statusCode, incompleteRecipe.body).toBe(201);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: incompleteRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);
    const archived = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archived.statusCode, archived.body).toBe(200);
    const created = await order(staff, productRow.id, `fractional-frozen-rate-${randomUUID()}`);
    await settle(staff, created, `fractional-frozen-rate-paid-${randomUUID()}`);
    const firstCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { items: true } });
    expect(firstCycle.items[0]!.knownCogsAmount).toBe(0n);
    expect((firstCycle.items[0]!.costSnapshot as any).components[0]).toMatchObject({ quantity: "1", unitCostSnapshot: "0.49", knownCostAmount: 0 });

    const laterReceipt = await receipt(manager, milk.id, "1000", new Date().toISOString(), 100_000);
    expect(laterReceipt.statusCode, laterReceipt.body).toBe(200);
    const repairedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Fractional frozen rate repaired ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "1", displayOrder: 0 },
        { componentKey: "extra-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "100", displayOrder: 1 },
      ],
    } });
    expect(repairedRecipe.statusCode, repairedRecipe.body).toBe(201);
    const repaired = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: repairedRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(repaired.statusCode, repaired.body).toBe(200);
    const finalCycle = await app.prisma.orderConsumption.findUniqueOrThrow({ where: { id: firstCycle.id }, include: { items: true, components: true } });
    expect(finalCycle.items[0]).toMatchObject({ knownCogsAmount: 49n, isCostComplete: true });
    expect((finalCycle.items[0]!.costSnapshot as any).components[0]).toMatchObject({ quantity: "101", unitCostSnapshot: "0.49", knownCostAmount: 49 });
    expect(finalCycle.components[0]!.requiredQuantity.toString()).toBe("101");
    expect(finalCycle.components[0]!.deductedQuantity.toString()).toBe("1");
    expect(finalCycle.components[0]!.outstandingQuantity.toString()).toBe("100");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("1999");
  });

  it("rounds summed raw recipe-source quantities only after same-stock aggregation", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Raw source precision milk");
    const coffee = await stock(manager, "Raw source precision unresolved coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "1", observedValueAmount: 1 });
    await count(manager, { stockItemId: coffee.id, observedQuantity: "0", observedValueAmount: 0 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Raw source nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "1", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const createFractionalRecipe = async (sourceCount: number) => app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Raw source precision ${sourceCount} ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "3",
      components: [
        ...Array.from({ length: sourceCount }, (_, index) => ({ componentKey: `micro-${index + 1}`, sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "0.000001", displayOrder: index })),
        { componentKey: "nested-coffee", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: sourceCount },
      ],
    } });
    const initialRecipe = await createFractionalRecipe(3);
    expect(initialRecipe.statusCode, initialRecipe.body).toBe(201);
    const fourthRecipe = await createFractionalRecipe(4);
    expect(fourthRecipe.statusCode, fourthRecipe.body).toBe(201);
    const fifthRecipe = await createFractionalRecipe(5);
    expect(fifthRecipe.statusCode, fifthRecipe.body).toBe(201);
    const archivedNested = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archivedNested.statusCode, archivedNested.body).toBe(200);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: initialRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);
    const created = await order(staff, productRow.id, `raw-source-precision-${randomUUID()}`);
    await settle(staff, created, `raw-source-precision-paid-${randomUUID()}`);
    const cycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { components: true } });
    expect(cycle.components[0]?.requiredQuantity.toString()).toBe("0.000001");
    expect(cycle.components[0]?.deductedQuantity.toString()).toBe("0.000001");

    const fourthConfig = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: fourthRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(fourthConfig.statusCode, fourthConfig.body).toBe(200);
    const afterFourth = await app.prisma.orderConsumption.findUniqueOrThrow({ where: { id: cycle.id }, include: { components: true, items: true } });
    expect(afterFourth.components[0]?.requiredQuantity.toString()).toBe("0.000001");
    expect(((afterFourth.items[0]!.costSnapshot as any).components[0].sourceComponents as any[])).toHaveLength(4);

    const fifthConfig = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 2, mode: "RECIPE", recipeId: fifthRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(fifthConfig.statusCode, fifthConfig.body).toBe(200);
    const afterFifth = await app.prisma.orderConsumption.findUniqueOrThrow({ where: { id: cycle.id }, include: { components: true } });
    expect(afterFifth.components[0]?.requiredQuantity.toString()).toBe("0.000002");
    expect(afterFifth.components[0]?.deductedQuantity.toString()).toBe("0.000002");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("0.999998");
  });

  it("keeps legacy source-less ambiguity retryable after a later recipe edit", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Legacy provenance retry milk");
    const coffee = await stock(manager, "Legacy provenance retry coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    await count(manager, { stockItemId: coffee.id, observedQuantity: "100", observedValueAmount: 5_000 });
    const productRow = await product();
    const nestedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Legacy retry archived nested ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "2", displayOrder: 0 }],
    } });
    expect(nestedRecipe.statusCode, nestedRecipe.body).toBe(201);
    const incompleteRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Legacy retry incomplete ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "saved-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "missing-nested", sourceKind: "RECIPE", nestedRecipeId: nestedRecipe.json().data.id, quantity: "1", displayOrder: 1 },
      ],
    } });
    expect(incompleteRecipe.statusCode, incompleteRecipe.body).toBe(201);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: incompleteRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(configured.statusCode, configured.body).toBe(200);
    const archived = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/recipes/${nestedRecipe.json().data.id}/archive`, cookies: manager, payload: { expectedVersion: 1 } });
    expect(archived.statusCode, archived.body).toBe(200);

    const created = await order(staff, productRow.id, `legacy-provenance-retry-${randomUUID()}`);
    await settle(staff, created, `legacy-provenance-retry-paid-${randomUUID()}`);
    const initialCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { items: true, components: true } });
    expect(initialCycle.status).toBe("PARTIALLY_POSTED");
    expect(initialCycle.components[0]?.deductedQuantity.toString()).toBe("10");

    const costingSnapshot = await app.prisma.orderItemCostingSnapshot.findFirstOrThrow({ where: { orderItem: { orderId: created.id } } });
    const legacyCostSnapshot = costingSnapshot.snapshot as any;
    legacyCostSnapshot.components = legacyCostSnapshot.components.map(({ sourceComponents: _sourceComponents, ...component }: any) => component);
    await app.prisma.orderItemCostingSnapshot.update({ where: { orderItemId: costingSnapshot.orderItemId }, data: { snapshot: legacyCostSnapshot } });
    const initialItem = initialCycle.items[0]!;
    const legacyConsumptionSnapshot = initialItem.costSnapshot as any;
    legacyConsumptionSnapshot.components = legacyConsumptionSnapshot.components.map(({ sourceComponents: _sourceComponents, ...component }: any) => component);
    await app.prisma.orderConsumptionItem.update({ where: { orderConsumptionId_orderItemId: { orderConsumptionId: initialCycle.id, orderItemId: initialItem.orderItemId } }, data: { costSnapshot: legacyConsumptionSnapshot } });

    const ambiguousRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Legacy retry ambiguous ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "extra-milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "5", displayOrder: 1 },
      ],
    } });
    expect(ambiguousRecipe.statusCode, ambiguousRecipe.body).toBe(201);
    const ambiguousUpdate = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 1, mode: "RECIPE", recipeId: ambiguousRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(ambiguousUpdate.statusCode, ambiguousUpdate.body).toBe(200);
    const afterAmbiguity = await app.prisma.orderItemCostingSnapshot.findUniqueOrThrow({ where: { orderItemId: costingSnapshot.orderItemId } });
    expect(afterAmbiguity.isComplete).toBe(false);
    expect(afterAmbiguity.missingReasons).toContain(`unattributed-component-change:${milk.id}`);
    const ambiguousAudit = await app.prisma.auditLog.findFirstOrThrow({ where: { operation: "UPDATE_PRODUCT_COSTING", entityId: productRow.id }, orderBy: { occurredAt: "desc" } });
    expect(ambiguousAudit.afterSnapshot).toMatchObject({ pendingOrderItemsResolved: 0, pendingOrdersPosted: 0 });

    const repairedRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Legacy retry resolved ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [
        { componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 },
        { componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "2", displayOrder: 1 },
      ],
    } });
    expect(repairedRecipe.statusCode, repairedRecipe.body).toBe(201);
    const repaired = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
      expectedVersion: 2, mode: "RECIPE", recipeId: repairedRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [],
    } });
    expect(repaired.statusCode, repaired.body).toBe(200);
    const resolvedAudit = await app.prisma.auditLog.findFirstOrThrow({ where: { operation: "UPDATE_PRODUCT_COSTING", entityId: productRow.id }, orderBy: { occurredAt: "desc" } });
    expect(resolvedAudit.afterSnapshot).toMatchObject({ pendingOrderItemsResolved: 1, pendingOrdersPosted: 1 });
    const finalSnapshot = await app.prisma.orderItemCostingSnapshot.findUniqueOrThrow({ where: { orderItemId: costingSnapshot.orderItemId } });
    expect(finalSnapshot.isComplete).toBe(true);
    const finalCycle = await app.prisma.orderConsumption.findUniqueOrThrow({ where: { id: initialCycle.id }, include: { items: true, components: true } });
    expect(finalCycle.status).toBe("POSTED");
    expect(finalCycle.items[0]).toMatchObject({ isCostComplete: true, knownCogsAmount: 1_100n });
    expect(finalCycle.components.map((component) => [component.stockItemId, component.requiredQuantity.toString(), component.deductedQuantity.toString()])).toEqual([
      [milk.id, "10", "10"],
      [coffee.id, "2", "2"],
    ]);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("90");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: coffee.id } })).quantityOnHand.toString()).toBe("98");
  });

  it("serializes recipe backfill before a multi-item receipt takes ingredient locks", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const first = await stock(manager, "Receipt backfill lock item one");
    const second = await stock(manager, "Receipt backfill lock item two");
    const [recipeStockItem, directStockItem] = first.id.localeCompare(second.id) < 0 ? [first, second] : [second, first];
    await activate(manager);
    const productRow = await product();
    const created = await order(staff, productRow.id, `receipt-backfill-order-${randomUUID()}`);
    await settle(staff, created, `receipt-backfill-paid-${randomUUID()}`);
    const recipeResponse = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Receipt backfill recipe ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "recipe-stock", sourceKind: "STOCK_ITEM", stockItemId: recipeStockItem.id, quantity: "1", displayOrder: 0 }],
    } });
    expect(recipeResponse.statusCode, recipeResponse.body).toBe(201);
    const purchase = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/purchases", cookies: manager, payload: {
      receivedAt: new Date(Date.now() - 1000).toISOString(),
      lines: [recipeStockItem, directStockItem].map((item) => ({ stockItemId: item.id, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: "10", directCostAmount: 1_000 })),
    } });
    expect(purchase.statusCode, purchase.body).toBe(201);

    let releaseStockLock!: () => void;
    const stockLockMayFinish = new Promise<void>((resolve) => { releaseStockLock = resolve; });
    let holderPid = 0;
    const stockLockHolder = app.prisma.$transaction(async (tx) => {
      const backend = await tx.$queryRaw<Array<{ pid: number }>>(Prisma.sql`SELECT pg_backend_pid() AS pid`);
      holderPid = backend[0]!.pid;
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`inventory:${recipeStockItem.id}`}::text))`);
      await stockLockMayFinish;
    });
    let released = false;
    const release = () => { if (!released) { released = true; releaseStockLock(); } };
    let posted: Promise<{ statusCode: number; body: string }> | undefined;
    let configured: Promise<{ statusCode: number; body: string }> | undefined;
    try {
      posted = app.inject({ method: "POST", url: `/api/v1/admin/inventory/purchases/${purchase.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `receipt-backfill-post-${randomUUID()}` }, payload: { expectedVersion: 1 } });
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ blockedByHolder: boolean }>>(Prisma.sql`SELECT EXISTS (SELECT 1 FROM pg_locks AS waiting WHERE waiting.locktype = 'advisory' AND waiting.granted = false AND ${holderPid} = ANY(pg_blocking_pids(waiting.pid))) AS "blockedByHolder"`);
        return rows[0]?.blockedByHolder ?? false;
      }, { timeout: 2_000, interval: 10 }).toBe(true);
      configured = app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: {
        expectedVersion: 1, mode: "RECIPE", recipeId: recipeResponse.json().data.id, recipeQuantity: "1",
        servedAlongside: [{ sourceKind: "STOCK_ITEM", stockItemId: directStockItem.id, quantity: "1" }],
        optionRules: [], combinations: [],
      } });
      await expect.poll(async () => {
        const rows = await app.prisma.$queryRaw<Array<{ stockWaiters: number; reviewWaiters: number; directInventoryHolders: number }>>(Prisma.sql`
          SELECT
            count(*) FILTER (WHERE NOT granted AND classid::bigint = ((hashtext(${"inventory:" + recipeStockItem.id}::text)::bigint >> 32) & 4294967295) AND objsubid = 1 AND objid::bigint = (hashtext(${"inventory:" + recipeStockItem.id}::text)::bigint & 4294967295))::int AS "stockWaiters",
            count(*) FILTER (WHERE NOT granted AND classid::bigint = ((hashtext(${"inventory-count-review"}::text)::bigint >> 32) & 4294967295) AND objsubid = 1 AND objid::bigint = (hashtext(${"inventory-count-review"}::text)::bigint & 4294967295))::int AS "reviewWaiters",
            count(*) FILTER (WHERE granted AND classid::bigint = ((hashtext(${"inventory:" + directStockItem.id}::text)::bigint >> 32) & 4294967295) AND objsubid = 1 AND objid::bigint = (hashtext(${"inventory:" + directStockItem.id}::text)::bigint & 4294967295))::int AS "directInventoryHolders"
          FROM pg_locks WHERE locktype = 'advisory'
        `);
        return rows[0];
      }, { timeout: 2_000, interval: 10 }).toMatchObject({ stockWaiters: 2, reviewWaiters: 0, directInventoryHolders: 0 });
    } finally {
      release();
    }
    await stockLockHolder;
    const [postedResponse, configuredResponse] = await Promise.all([posted!, configured!]);
    expect(postedResponse.statusCode, postedResponse.body).toBe(200);
    expect(configuredResponse.statusCode, configuredResponse.body).toBe(200);
  });

  it("preserves known historical component cost and does not consume an old receipt during recipe backfill", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const milk = await stock(manager, "Late recipe known milk");
    const coffee = await stock(manager, "Late recipe unknown coffee");
    await activate(manager);
    await count(manager, { stockItemId: milk.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: milk.id, quantity: "10" }, { stockItemId: coffee.id, quantity: "20" }]);
    const created = await order(staff, productRow.id, `late-recipe-known-component-${randomUUID()}`);
    await settle(staff, created, `late-recipe-known-component-paid-${randomUUID()}`);
    const original = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { items: true, components: true } });
    expect(original.items[0]!.knownCogsAmount).toBe(1_000n);
    expect(original.items[0]!.isCostComplete).toBe(false);
    expect(original.components.find((component) => component.stockItemId === milk.id)?.requiredQuantity.toString()).toBe("10");

    const addedMilk = await receipt(manager, milk.id, "100", new Date().toISOString(), 50_000);
    expect(addedMilk.statusCode, addedMilk.body).toBe(200);
    const replacementRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Late recipe refreshed ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 }, { componentKey: "coffee", sourceKind: "STOCK_ITEM", stockItemId: coffee.id, quantity: "20", displayOrder: 1 }],
    } });
    expect(replacementRecipe.statusCode, replacementRecipe.body).toBe(201);
    const reconfigured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${productRow.id}/costing`, cookies: manager, payload: { expectedVersion: 1, mode: "RECIPE", recipeId: replacementRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [] } });
    expect(reconfigured.statusCode, reconfigured.body).toBe(200);

    const refreshed = await app.prisma.orderConsumption.findUniqueOrThrow({ where: { id: original.id }, include: { items: true, components: true } });
    expect(refreshed.items[0]!.knownCogsAmount).toBe(1_000n);
    expect(refreshed.items[0]!.theoreticalCogsAmount).toBeNull();
    expect(refreshed.components.find((component) => component.stockItemId === milk.id)?.requiredQuantity.toString()).toBe("10");
    expect(refreshed.components.find((component) => component.stockItemId === milk.id)?.knownCostAmount).toBe(1_000n);

    const missingRecipeProduct = await product();
    const pendingOrder = await order(staff, missingRecipeProduct.id, `late-recipe-receipt-eligibility-${randomUUID()}`);
    await settle(staff, pendingOrder, `late-recipe-receipt-eligibility-paid-${randomUUID()}`);
    const priorReceipt = await receipt(manager, milk.id, "50", new Date().toISOString(), 5_000);
    expect(priorReceipt.statusCode, priorReceipt.body).toBe(200);
    const lateRecipe = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/recipes", cookies: manager, payload: {
      name: `Late recipe pending ${randomUUID()}`, outputUnit: "PIECE", yieldQuantity: "1",
      components: [{ componentKey: "milk", sourceKind: "STOCK_ITEM", stockItemId: milk.id, quantity: "10", displayOrder: 0 }],
    } });
    expect(lateRecipe.statusCode, lateRecipe.body).toBe(201);
    const configured = await app.inject({ method: "PUT", url: `/api/v1/admin/products/${missingRecipeProduct.id}/costing`, cookies: manager, payload: { expectedVersion: 1, mode: "RECIPE", recipeId: lateRecipe.json().data.id, recipeQuantity: "1", optionRules: [], combinations: [] } });
    expect(configured.statusCode, configured.body).toBe(200);
    const pendingConsumption = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: pendingOrder.id }, include: { components: true } });
    expect(pendingConsumption.components[0]?.status).toBe("PENDING_SHORTAGE");
    expect(pendingConsumption.components[0]?.outstandingQuantity.toString()).toBe("10");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: pendingConsumption.id, kind: "ORDER_CONSUMPTION" } })).toBe(0);
    const balanceBeforeEligibleReceipt = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } });
    const newReceipt = await receipt(manager, milk.id, "10", new Date().toISOString(), 1_000);
    expect(newReceipt.statusCode, newReceipt.body).toBe(200);
    const balanceAfterEligibleReceipt = await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } });
    expect(balanceAfterEligibleReceipt.quantityOnHand.toString()).toBe(balanceBeforeEligibleReceipt.quantityOnHand.toString());
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: pendingConsumption.id, kind: "ORDER_CONSUMPTION" } })).toBe(1);
  });

  it("keeps legacy repayment cost and report basis without creating a new inventory deduction", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Legacy repayment beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(Date.now() + 86_400_000));
      const managerSaleDay = await login("DEVELOPER");
      const staffSaleDay = await login("STAFF");
      const created = await order(staffSaleDay, productRow.id, `legacy-repayment-${randomUUID()}`);
      const paid = await settle(staffSaleDay, created, `legacy-repayment-first-${randomUUID()}`);
      const firstCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, include: { items: true } });
      expect(firstCycle.items[0]!.knownCogsAmount).toBe(1_000n);
      await app.prisma.orderConsumption.update({ where: { id: firstCycle.id }, data: { isLegacy: true } });
      const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0].id}/reverse`, cookies: managerSaleDay, payload: { expectedVersion: paid.version, reason: "Legacy record reconciliation" } });
      expect(reversed.statusCode, reversed.body).toBe(200);
      vi.setSystemTime(new Date(Date.now() + 86_400_000));
      const managerLater = await login("DEVELOPER");
      const staffLater = await login("STAFF");
      const repaid = await settle(staffLater, reversed.json().data, `legacy-repayment-second-${randomUUID()}`);
      const secondCycle = await app.prisma.orderConsumption.findFirstOrThrow({ where: { orderId: created.id }, orderBy: { cycleNumber: "desc" }, include: { items: true } });
      expect(secondCycle).toMatchObject({ isLegacy: true, status: "UNTRACKED", knownCogsAmount: 1_000n, theoreticalCogsAmount: 1_000n });
      expect(secondCycle.items[0]!.knownCogsAmount).toBe(1_000n);
      expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: secondCycle.id } })).toBe(0);
      expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
      const reportDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const report = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${reportDate}&toDate=${reportDate}`, cookies: managerLater });
      expect(report.statusCode, report.body).toBe(200);
      expect(report.json().data).toMatchObject({ totals: { netSalesAmount: repaid.totalAmount, theoreticalCogsAmount: 1_000 }, costBasis: { legacy: { orderItemCount: 1 } } });
      expect(report.json().data.inventoryConsumption.amount).toBe(0);
      expect(report.json().data.inventoryConsumption.varianceAmount).toBeNull();
      const originalSaleDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(firstCycle.recognizedAt);
      const originalDayReport = await app.inject({ method: "GET", url: `/api/v1/admin/reports/gross-profit?fromDate=${originalSaleDate}&toDate=${originalSaleDate}`, cookies: managerLater });
      expect(originalDayReport.statusCode, originalDayReport.body).toBe(200);
      expect(originalDayReport.json().data.inventoryConsumption.amount).toBe(1_000);
      expect(originalDayReport.json().data.inventoryConsumption.varianceAmount).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not backfill a newly completed recipe across a later physical count", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Late recipe count beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    const created = await order(staff, productRow.id, `late-recipe-order-${randomUUID()}`);
    const paid = await settle(staff, created, `late-recipe-paid-${randomUUID()}`);
    expect(paid.paymentStatus).toBe("PAID");

    await count(manager, { stockItemId: beans.id, observedQuantity: "90", observedValueAmount: 9_000 }, { kind: "PHYSICAL", reason: "شمارش پس از فروش" });
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const component = await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderConsumption: { orderId: created.id } } });
    expect(component).toMatchObject({ status: "RECONCILED", countAbsorbedQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) } });
    expect(component.countAbsorbedQuantity.toString()).toBe("10");
    expect(component.deductedQuantity.toString()).toBe("0");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: component.orderConsumptionId, kind: "ORDER_CONSUMPTION" } })).toBe(0);
  });

  it("rejects stale count decisions when an open order changes and posts after review is refreshed", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Stale count beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const created = await order(staff, productRow.id, `stale-count-order-${randomUUID()}`);
    const item = await app.prisma.orderItem.findFirstOrThrow({ where: { orderId: created.id } });
    const draft = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: {
      kind: "PHYSICAL", reason: "شمارش دوره‌ای", lines: [{ stockItemId: beans.id, observedQuantity: "90", observedValueAmount: 9_000 }],
      orderItemDecisions: [{ orderItemId: item.id, stockItemId: beans.id, includedInCount: false }],
    } });
    expect(draft.statusCode, draft.body).toBe(201);

    const changedOrder = await app.inject({ method: "PATCH", url: `/api/v1/orders/${created.id}`, cookies: staff, payload: { expectedVersion: created.version, itemUpdates: [{ orderItemId: item.id, quantity: 2 }] } });
    expect(changedOrder.statusCode, changedOrder.body).toBe(200);
    const stalePost = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `stale-count-post-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(stalePost.statusCode).toBe(409);

    const refreshed = await app.inject({ method: "PATCH", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}`, cookies: manager, payload: {
      expectedVersion: 1, reason: "بازبینی سفارش تغییرکرده", lines: [{ stockItemId: beans.id, observedQuantity: "90", observedValueAmount: 9_000 }],
      orderItemDecisions: [{ orderItemId: item.id, stockItemId: beans.id, includedInCount: false }],
    } });
    expect(refreshed.statusCode, refreshed.body).toBe(200);
    const postKey = `refreshed-count-post-${randomUUID()}`;
    const posted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": postKey }, payload: { expectedVersion: 2 } });
    expect(posted.statusCode, posted.body).toBe(200);
    const replay = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": postKey }, payload: { expectedVersion: 2 } });
    expect(replay.statusCode, replay.body).toBe(200);
    expect(replay.json().data.status).toBe("POSTED");

    await settle(staff, changedOrder.json().data, `stale-count-order-paid-${randomUUID()}`);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("70");
    expect((await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderItemId: item.id } })).countAbsorbedQuantity.toString()).toBe("0");
  });

  it("distinguishes applied and count-included purchase lines and rejects future receipt times", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Mixed receipt beans");
    const milk = await stock(manager, "Mixed receipt milk", "MILLILITER");
    const untracked = await stock(manager, "Mixed receipt untracked");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const receivedAt = new Date().toISOString();
    const purchase = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/purchases", cookies: manager, payload: {
      receivedAt, lines: [
        { stockItemId: beans.id, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: "10", directCostAmount: 1_000 },
        { stockItemId: milk.id, conversionId: null, purchaseUnitLabel: "MILLILITER", purchaseQuantity: "20", directCostAmount: 500 },
        { stockItemId: untracked.id, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: "5", directCostAmount: 250 },
      ],
    } });
    expect(purchase.statusCode, purchase.body).toBe(201);
    await count(manager, { stockItemId: milk.id, observedQuantity: "20", observedValueAmount: 500 });
    const posted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/purchases/${purchase.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `mixed-receipt-post-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(posted.statusCode, posted.body).toBe(200);
    expect(posted.json().data.lines.map((line: any) => line.inventoryOutcome)).toEqual(["APPLIED", "INCLUDED_IN_COUNT", "UNTRACKED"]);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("110");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: milk.id } })).quantityOnHand.toString()).toBe("20");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: untracked.id } })).quantityOnHand.toString()).toBe("0");

    const future = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/purchases", cookies: manager, payload: {
      receivedAt: new Date(Date.now() + 60_000).toISOString(), lines: [{ stockItemId: beans.id, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: "1", directCostAmount: 100 }],
    } });
    expect(future.statusCode).toBe(422);
  });

  it("absorbs a partially paid order item by ingredient when the opening count already includes its use", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Count-absorbed beans");
    await activate(manager);
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);
    const created = await order(staff, productRow.id, `count-absorption-order-${randomUUID()}`);
    const partial = await settle(staff, created, `count-absorption-partial-${randomUUID()}`, 3_000);
    const orderItem = await app.prisma.orderItem.findFirstOrThrow({ where: { orderId: created.id } });

    const candidates = await app.inject({ method: "GET", url: `/api/v1/admin/inventory/count-candidates?stockItemIds=${beans.id}`, cookies: manager });
    expect(candidates.statusCode, candidates.body).toBe(200);
    expect(candidates.json().data.candidates).toEqual([expect.objectContaining({ orderItemId: orderItem.id, stockItemId: beans.id, orderNumber: expect.any(String), paymentStatus: "PARTIALLY_PAID", requiredQuantity: "10" })]);
    await count(manager, { stockItemId: beans.id, observedQuantity: "90", observedValueAmount: 9_000 }, { orderItemDecisions: [{ orderItemId: orderItem.id, stockItemId: beans.id, includedInCount: true }] });
    const paid = await settle(staff, partial, `count-absorption-final-${randomUUID()}`, 7_000);

    const component = await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderConsumption: { orderId: created.id } } });
    expect(component).toMatchObject({ requiredQuantity: { toString: expect.any(Function) }, countAbsorbedQuantity: { toString: expect.any(Function) }, deductedQuantity: { toString: expect.any(Function) }, outstandingQuantity: { toString: expect.any(Function) }, status: "RECONCILED" });
    expect(component.countAbsorbedQuantity.toString()).toBe("10");
    expect(component.deductedQuantity.toString()).toBe("0");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("90");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionId: component.orderConsumptionId, kind: "ORDER_CONSUMPTION" } })).toBe(0);
    expect(paid.paymentStatus).toBe("PAID");
  });

  it("reconciles only the remaining component shortage at a physical count and cancels it on reversal without restoring posted stock", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Shortage-count beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "150" }]);
    const created = await order(staff, productRow.id, `shortage-count-order-${randomUUID()}`);
    const paid = await settle(staff, created, `shortage-count-payment-${randomUUID()}`);
    const initial = await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderConsumption: { orderId: created.id } } });
    expect(initial.deductedQuantity.toString()).toBe("100");
    expect(initial.outstandingQuantity.toString()).toBe("50");

    const correction = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "PHYSICAL", reason: "شمارش پس از کسری", lines: [{ stockItemId: beans.id, observedQuantity: "20", observedValueAmount: 2_000 }], orderItemDecisions: [] } });
    expect(correction.statusCode, correction.body).toBe(201);
    const posted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${correction.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `shortage-count-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(posted.statusCode, posted.body).toBe(200);
    const reconciled = await app.prisma.orderConsumptionComponent.findUniqueOrThrow({ where: { id: initial.id } });
    expect(reconciled).toMatchObject({ status: "RECONCILED", deductedQuantity: { toString: expect.any(Function) }, outstandingQuantity: { toString: expect.any(Function) }, countAbsorbedQuantity: { toString: expect.any(Function) } });
    expect(reconciled.deductedQuantity.toString()).toBe("100");
    expect(reconciled.outstandingQuantity.toString()).toBe("0");
    expect(reconciled.countAbsorbedQuantity.toString()).toBe("50");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("20");

    const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0].id}/reverse`, cookies: manager, payload: { expectedVersion: paid.version, reason: "پرداخت برگشت خورد" } });
    expect(reversed.statusCode, reversed.body).toBe(200);
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("20");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionComponentId: initial.id, kind: "ORDER_CONSUMPTION" } })).toBe(1);

    const secondOrder = await order(staff, productRow.id, `reversal-shortage-order-${randomUUID()}`);
    const secondPaid = await settle(staff, secondOrder, `reversal-shortage-payment-${randomUUID()}`);
    const secondComponent = await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderConsumption: { orderId: secondOrder.id } } });
    expect(secondComponent.deductedQuantity.toString()).toBe("20");
    expect(secondComponent.outstandingQuantity.toString()).toBe("130");
    const secondReversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${secondPaid.settlements[0].id}/reverse`, cookies: manager, payload: { expectedVersion: secondPaid.version, reason: "کسری پس از برگشت پرداخت لغو شد" } });
    expect(secondReversed.statusCode, secondReversed.body).toBe(200);
    const cancelled = await app.prisma.orderConsumptionComponent.findUniqueOrThrow({ where: { id: secondComponent.id } });
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.deductedQuantity.toString()).toBe("20");
    expect(cancelled.cancelledQuantity.toString()).toBe("130");
    expect((await app.prisma.inventoryBalance.findUniqueOrThrow({ where: { stockItemId: beans.id } })).quantityOnHand.toString()).toBe("0");
  });

  it("rejects a stale count when a zero-stock shortage is reversed and its order is deleted", async () => {
    const manager = await login("DEVELOPER");
    const staff = await login("STAFF");
    const beans = await stock(manager, "Cancelled shortage count beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "0", observedValueAmount: 0 });
    const productRow = await product();
    await recipe(manager, productRow.id, [{ stockItemId: beans.id, quantity: "10" }]);

    const draft = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "PHYSICAL", reason: "شمارش پیش از سفارش", lines: [{ stockItemId: beans.id, observedQuantity: "0", observedValueAmount: 0 }] } });
    expect(draft.statusCode, draft.body).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const created = await order(staff, productRow.id, `cancelled-shortage-after-count-${randomUUID()}`);
    const paid = await settle(staff, created, `cancelled-shortage-paid-${randomUUID()}`);
    const component = await app.prisma.orderConsumptionComponent.findFirstOrThrow({ where: { orderConsumption: { orderId: created.id } } });
    expect(component.status).toBe("PENDING_SHORTAGE");
    expect(await app.prisma.inventoryMovement.count({ where: { orderConsumptionComponentId: component.id, kind: "ORDER_CONSUMPTION" } })).toBe(0);

    const reversed = await app.inject({ method: "POST", url: `/api/v1/admin/settlements/${paid.settlements[0].id}/reverse`, cookies: manager, payload: { expectedVersion: paid.version, reason: "سفارش حذف شد" } });
    expect(reversed.statusCode, reversed.body).toBe(200);
    const deleted = await app.inject({ method: "POST", url: `/api/v1/orders/${created.id}/delete`, cookies: manager, payload: { expectedVersion: reversed.json().data.version, reason: "سفارش آزمایشی" } });
    expect(deleted.statusCode, deleted.body).toBe(200);
    expect((await app.prisma.orderConsumptionComponent.findUniqueOrThrow({ where: { id: component.id } })).status).toBe("CANCELLED");

    const posted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `cancelled-shortage-count-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(posted.statusCode, posted.body).toBe(409);
    expect(posted.json().error.message).toContain("used a counted ingredient after this count was measured");
  });

  it("allows a purchase return entered later when its physical event followed an earlier measured count", async () => {
    const manager = await login("DEVELOPER");
    const beans = await stock(manager, "Late-entered return beans");
    await activate(manager);
    await count(manager, { stockItemId: beans.id, observedQuantity: "100", observedValueAmount: 10_000 });

    const purchase = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/purchases", cookies: manager, payload: { receivedAt: new Date().toISOString(), supplier: "Test supplier", lines: [{ stockItemId: beans.id, conversionId: null, purchaseUnitLabel: "GRAM", purchaseQuantity: "10", directCostAmount: 1_000 }] } });
    expect(purchase.statusCode, purchase.body).toBe(201);
    const purchasePosted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/purchases/${purchase.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `late-return-receipt-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(purchasePosted.statusCode, purchasePosted.body).toBe(200);

    const draft = await app.inject({ method: "POST", url: "/api/v1/admin/inventory/counts", cookies: manager, payload: { kind: "PHYSICAL", reason: "شمارش پیش از ثبت دیرهنگام مرجوعی", lines: [{ stockItemId: beans.id, observedQuantity: "110", observedValueAmount: 11_000 }] } });
    expect(draft.statusCode, draft.body).toBe(201);
    const measuredAt = new Date(draft.json().data.measuredAt);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const occurredAt = new Date(measuredAt.getTime() + 10).toISOString();
    expect(Date.parse(occurredAt)).toBeLessThan(Date.now());
    const countPosted = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/counts/${draft.json().data.id}/post`, cookies: manager, headers: { "idempotency-key": `late-return-count-${randomUUID()}` }, payload: { expectedVersion: 1 } });
    expect(countPosted.statusCode, countPosted.body).toBe(200);

    const returned = await app.inject({ method: "POST", url: `/api/v1/admin/inventory/purchases/${purchase.json().data.id}/returns`, cookies: manager, headers: { "idempotency-key": `late-return-event-${randomUUID()}` }, payload: { purchaseLineId: purchasePosted.json().data.lines[0].id, baseQuantity: "1", occurredAt, reason: "ثبت مرجوعی پس از شمارش" } });
    expect(returned.statusCode, returned.body).toBe(201);
    expect(returned.json().data.occurredAt).toBe(occurredAt);
  });
});
