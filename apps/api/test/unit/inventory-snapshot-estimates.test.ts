import { describe, expect, it } from "vitest";
import { mergeNewEstimateEntries } from "../../src/modules/inventory/snapshot-estimates.js";

describe("frozen costing snapshot estimates", () => {
  it("adds only new estimate line amounts while preserving an existing line", () => {
    const prior = [{ name: "Brownie", amount: 200 }];
    const refreshed = [
      { name: "Brownie", amount: 900 },
      { name: "Drink", amount: 1_500 },
      { name: "Cookie", amount: 300 },
    ];

    const merged = mergeNewEstimateEntries(prior, refreshed, true);

    expect(merged.additions).toEqual([
      { name: "Drink", amount: 1_500 },
      { name: "Cookie", amount: 300 },
    ]);
    expect(merged.totalAmount).toBe(1_800);
    expect(prior.reduce((sum, line) => sum + line.amount, merged.totalAmount)).toBe(2_000);
  });

  it("does not add refreshed estimates when the saved snapshot has no missing estimate", () => {
    expect(mergeNewEstimateEntries([{ name: "Brownie", amount: 200 }], [{ name: "Cookie", amount: 300 }], false))
      .toEqual({ additions: [], totalAmount: 0 });
  });
});
