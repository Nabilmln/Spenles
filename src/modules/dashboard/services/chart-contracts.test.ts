import { describe, expect, it } from "vitest";
import { buildDailyCashFlowContract } from "./chart-contracts";
import { monthIntervalForKey } from "./periods";

describe("buildDailyCashFlowContract", () => {
  it("zero-fills missing calendar days and normalizes plot ratios", () => {
    const interval = monthIntervalForKey("2026-08");
    const contract = buildDailyCashFlowContract(interval, [
      { period: "2026-08-01", income: 100n, expense: 40n },
      { period: "2026-08-05", income: 0n, expense: 25n },
    ]);

    expect(contract.points).toHaveLength(31);
    expect(contract.points[0].incomePlot).toBe(1);
    expect(contract.points[4].expenseIdr).toBe("25");
    expect(contract.totalIncome).toBe(100n);
    expect(contract.totalExpense).toBe(65n);
  });
});
