import { describe, expect, it } from "vitest";
import {
  calculatePayplanSlipMetrics,
  calculatePayplanTotals,
  resolvePayplanEffectiveEndDate,
} from "./payplan-metrics";

describe("resolvePayplanEffectiveEndDate", () => {
  it("returns H-1 of nextPaydayDate", () => {
    expect(resolvePayplanEffectiveEndDate("2026-12-25")).toBe("2026-12-24");
    expect(resolvePayplanEffectiveEndDate("2027-01-01")).toBe("2026-12-31");
  });
});

describe("calculatePayplanSlipMetrics", () => {
  it("computes remaining salary and preserves savings when expenses stay within budget", () => {
    const metrics = calculatePayplanSlipMetrics({
      salaryAmount: 10_000_000n,
      items: [
        {
          id: "food",
          kind: "expense",
          allocatedAmount: 3_000_000n,
          spentAmount: 2_000_000n,
        },
        {
          id: "saving-1",
          kind: "saving",
          allocatedAmount: 2_000_000n,
          spentAmount: 0n,
        },
      ],
    });

    expect(metrics.totalSpent).toBe(2_000_000n);
    expect(metrics.remainingSalary).toBe(8_000_000n);
    expect(metrics.unallocatedSalary).toBe(5_000_000n);
    expect(metrics.percentageBps).toBe(2_000n);
    expect(metrics.remainingPercentageBps).toBe(8_000n);
    expect(metrics.status).toBe("safe");
    expect(metrics.items[0]?.remainingAmount).toBe(1_000_000n);
    expect(metrics.items[0]?.remainingPercentageBps).toBe(3_333n);
    expect(metrics.items[1]?.preservedAmount).toBe(2_000_000n);
    expect(metrics.items[1]?.remainingPercentageBps).toBe(10_000n);
    expect(metrics.items[1]?.cutAmount).toBe(0n);
    expect(metrics.items[1]?.status).toBe("safe");
  });

  it("cuts lower-priority savings first when expenses eat into saving allocations", () => {
    const metrics = calculatePayplanSlipMetrics({
      salaryAmount: 10_000_000n,
      items: [
        {
          id: "food",
          kind: "expense",
          allocatedAmount: 6_000_000n,
          spentAmount: 7_500_000n,
        },
        {
          id: "saving-priority",
          kind: "saving",
          allocatedAmount: 2_000_000n,
          spentAmount: 0n,
        },
        {
          id: "saving-secondary",
          kind: "saving",
          allocatedAmount: 2_000_000n,
          spentAmount: 0n,
        },
      ],
    });

    expect(metrics.remainingSalary).toBe(2_500_000n);
    expect(metrics.items[0]?.status).toBe("exceeded");
    expect(metrics.items[0]?.remainingAmount).toBe(-1_500_000n);
    expect(metrics.items[1]?.preservedAmount).toBe(2_000_000n);
    expect(metrics.items[1]?.cutAmount).toBe(0n);
    expect(metrics.items[2]?.preservedAmount).toBe(500_000n);
    expect(metrics.items[2]?.cutAmount).toBe(1_500_000n);
    expect(metrics.items[2]?.status).toBe("warning");
  });

  it("allows negative remaining salary when expenses exceed salary (never clamped to 0)", () => {
    const metrics = calculatePayplanSlipMetrics({
      salaryAmount: 5_000_000n,
      items: [
        {
          id: "rent",
          kind: "expense",
          allocatedAmount: 4_000_000n,
          spentAmount: 5_600_000n,
        },
        {
          id: "saving",
          kind: "saving",
          allocatedAmount: 1_000_000n,
          spentAmount: 0n,
        },
      ],
    });

    expect(metrics.remainingSalary).toBe(-600_000n);
    expect(metrics.remainingPercentageBps).toBe(0n);
    expect(metrics.status).toBe("exceeded");
    expect(metrics.items[1]?.preservedAmount).toBe(0n);
    expect(metrics.items[1]?.cutAmount).toBe(1_000_000n);
    expect(metrics.items[1]?.status).toBe("exceeded");
  });
});

describe("calculatePayplanTotals", () => {
  it("sums income and remaining salary across all slips including negative balances", () => {
    const totals = calculatePayplanTotals([
      { salaryAmount: 10_000_000n, remainingSalary: 2_500_000n },
      { salaryAmount: 8_000_000n, remainingSalary: -500_000n },
    ]);
    expect(totals.totalIncome).toBe(18_000_000n);
    expect(totals.totalRemaining).toBe(2_000_000n);
  });
});
