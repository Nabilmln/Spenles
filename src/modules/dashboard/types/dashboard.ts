export type DashboardPreset =
  | "current-month"
  | "previous-month"
  | "last-3-months"
  | "last-6-months"
  | "current-year";

export type DashboardSelection =
  | { kind: "preset"; period: DashboardPreset }
  | { kind: "month"; month: string }
  | { kind: "custom"; from: string; to: string };

export type DashboardFilters = {
  selection: DashboardSelection;
};

export type DashboardSearchParams = Record<
  string,
  string | string[] | undefined
>;

export type DateInterval = {
  start: Date;
  end: Date;
  startDate: string;
  endDateExclusive: string;
  label: string;
};

export type IncomeExpensePoint = {
  period: string;
  label: string;
  incomeIdr: string;
  expenseIdr: string;
  incomePlot: number;
  expensePlot: number;
};

export type RecentDashboardTransaction = {
  id: string;
  type: "income" | "expense";
  amountIdr: string;
  transactionAt: Date;
  note: string | null;
  accountName: string;
  categoryName: string;
  categoryId: string;
  categoryIcon: string | null;
};
