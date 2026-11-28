import { expect, it } from "vitest";
import { inventoryErrorMessage } from "./inventory-errors";

it("explains the mixed inventory periods restriction in pricing reports", () => {
  expect(inventoryErrorMessage({
    kind: "response", status: 422, code: "BUSINESS_RULE_VIOLATION",
    message: "Pricing reports cannot combine legacy and current inventory cost periods.",
  })).toContain("بهای دوره‌ی قدیم و جدید موجودی");
});
