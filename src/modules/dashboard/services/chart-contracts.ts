import type { DateInterval, IncomeExpensePoint } from "../types/dashboard";

type IncomeExpensePeriod = {
  period: string;
  income: bigint;
  expense: bigint;
};

function normalizedPlot(value: bigint, maximum: bigint) {
  if (maximum === 0n) return 0;
  return Number((value * 10_000n) / maximum) / 10_000;
}

function enumerateDays(startDate: string, endDateExclusive: string) {
  const result: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDateExclusive}T00:00:00Z`);
  while (cursor < end) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function compactDayLabel(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

export function buildDailyCashFlowContract(
  interval: DateInterval,
  rows: IncomeExpensePeriod[],
) {
  const days = enumerateDays(interval.startDate, interval.endDateExclusive);
  const byPeriod = new Map(rows.map((row) => [row.period, row]));
  const filled = days.map(
    (period) => byPeriod.get(period) ?? { period, income: 0n, expense: 0n },
  );
  const maximum = filled.reduce(
    (value, item) =>
      item.income > value
        ? item.income
        : item.expense > value
          ? item.expense
          : value,
    0n,
  );
  const totalIncome = filled.reduce((sum, item) => sum + item.income, 0n);
  const totalExpense = filled.reduce((sum, item) => sum + item.expense, 0n);

  const points: IncomeExpensePoint[] = filled.map((item) => ({
    period: item.period,
    label: compactDayLabel(item.period),
    incomeIdr: item.income.toString(),
    expenseIdr: item.expense.toString(),
    incomePlot: normalizedPlot(item.income, maximum),
    expensePlot: normalizedPlot(item.expense, maximum),
  }));

  return { points, totalIncome, totalExpense };
}
