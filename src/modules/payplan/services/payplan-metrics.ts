import { addCalendarDays } from "@/lib/dates/calendar";

export type PayplanStatus = "safe" | "warning" | "exceeded";

export type PayplanItemMetricsInput = {
  id: string;
  kind: "expense" | "saving";
  allocatedAmount: bigint;
  spentAmount: bigint;
};

export type PayplanItemMetrics = {
  id: string;
  kind: "expense" | "saving";
  allocatedAmount: bigint;
  spentAmount: bigint;
  remainingAmount: bigint;
  preservedAmount: bigint;
  cutAmount: bigint;
  percentageBps: bigint;
  remainingPercentageBps: bigint;
  status: PayplanStatus;
};

export type PayplanSlipMetrics = {
  salaryAmount: bigint;
  totalSpent: bigint;
  remainingSalary: bigint;
  totalAllocated: bigint;
  totalExpenseAllocated: bigint;
  totalSavingAllocated: bigint;
  unallocatedSalary: bigint;
  percentageBps: bigint;
  remainingPercentageBps: bigint;
  status: PayplanStatus;
  items: PayplanItemMetrics[];
};

function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n;
  return (numerator + denominator / 2n) / denominator;
}

/**
 * PayPlan treats nextPaydayDate as exclusive, so the effective final day
 * of the slip period is H-1 (nextPaydayDate - 1 calendar day).
 */
export function resolvePayplanEffectiveEndDate(nextPaydayDate: string): string {
  return addCalendarDays(nextPaydayDate, -1) ?? nextPaydayDate;
}

function resolveUsageStatus(used: bigint, limit: bigint): PayplanStatus {
  if (used > limit) return "exceeded";
  if (used * 10_000n >= limit * 8_000n) return "warning";
  return "safe";
}

/**
 * Computes deterministic BigInt metrics for a PayPlan slip and its ordered items.
 * Remaining salary allows negative values when actual expenses exceed salary.
 * Planned saving items are funded from the positive remaining salary pool in
 * user-defined priority order (`items` order), reflecting overspend cuts.
 */
export function calculatePayplanSlipMetrics({
  salaryAmount,
  items,
}: {
  salaryAmount: bigint;
  items: PayplanItemMetricsInput[];
}): PayplanSlipMetrics {
  if (salaryAmount <= 0n) {
    throw new Error("Salary amount must be positive.");
  }

  let totalSpent = 0n;
  let totalAllocated = 0n;
  let totalExpenseAllocated = 0n;
  let totalSavingAllocated = 0n;

  for (const item of items) {
    if (item.allocatedAmount <= 0n) {
      throw new Error("Item allocation must be positive.");
    }
    totalAllocated += item.allocatedAmount;
    if (item.kind === "expense") {
      totalExpenseAllocated += item.allocatedAmount;
      totalSpent += item.spentAmount;
    } else {
      totalSavingAllocated += item.allocatedAmount;
    }
  }

  const remainingSalary = salaryAmount - totalSpent;
  const unallocatedSalary = salaryAmount - totalAllocated;
  const percentageBps = divideHalfUp(totalSpent * 10_000n, salaryAmount);
  const remainingPercentageBps =
    remainingSalary <= 0n
      ? 0n
      : divideHalfUp(remainingSalary * 10_000n, salaryAmount);
  const status = resolveUsageStatus(totalSpent, salaryAmount);

  let savingPool = remainingSalary > 0n ? remainingSalary : 0n;

  const computedItems: PayplanItemMetrics[] = items.map((item) => {
    if (item.kind === "expense") {
      const remainingAmount = item.allocatedAmount - item.spentAmount;
      const itemRemainingPctBps =
        remainingAmount <= 0n
          ? 0n
          : divideHalfUp(remainingAmount * 10_000n, item.allocatedAmount);
      return {
        id: item.id,
        kind: "expense",
        allocatedAmount: item.allocatedAmount,
        spentAmount: item.spentAmount,
        remainingAmount,
        preservedAmount: 0n,
        cutAmount: 0n,
        percentageBps: divideHalfUp(item.spentAmount * 10_000n, item.allocatedAmount),
        remainingPercentageBps: itemRemainingPctBps,
        status: resolveUsageStatus(item.spentAmount, item.allocatedAmount),
      };
    }

    const preservedAmount =
      savingPool >= item.allocatedAmount ? item.allocatedAmount : savingPool;
    savingPool -= preservedAmount;
    const cutAmount = item.allocatedAmount - preservedAmount;
    const savingStatus: PayplanStatus =
      cutAmount === 0n ? "safe" : preservedAmount > 0n ? "warning" : "exceeded";
    const savingPctBps = divideHalfUp(
      preservedAmount * 10_000n,
      item.allocatedAmount,
    );

    return {
      id: item.id,
      kind: "saving",
      allocatedAmount: item.allocatedAmount,
      spentAmount: 0n,
      remainingAmount: preservedAmount,
      preservedAmount,
      cutAmount,
      percentageBps: savingPctBps,
      remainingPercentageBps: savingPctBps,
      status: savingStatus,
    };
  });

  return {
    salaryAmount,
    totalSpent,
    remainingSalary,
    totalAllocated,
    totalExpenseAllocated,
    totalSavingAllocated,
    unallocatedSalary,
    percentageBps,
    remainingPercentageBps,
    status,
    items: computedItems,
  };
}

export function calculatePayplanTotals(
  slips: Array<{ salaryAmount: bigint; remainingSalary: bigint }>,
) {
  let totalIncome = 0n;
  let totalRemaining = 0n;
  for (const slip of slips) {
    totalIncome += slip.salaryAmount;
    totalRemaining += slip.remainingSalary;
  }
  return { totalIncome, totalRemaining };
}
