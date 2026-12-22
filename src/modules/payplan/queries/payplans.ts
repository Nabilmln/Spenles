import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Database } from "@/db/types";
import {
  calculatePayplanSlipMetrics,
  calculatePayplanTotals,
  resolvePayplanEffectiveEndDate,
  type PayplanStatus,
} from "../services/payplan-metrics";

type RawPayplan = {
  id: string;
  title: string;
  salary_amount: string;
  payday_date: string;
  next_payday_date: string;
  created_at: Date;
  updated_at: Date;
};

type RawPayplanItem = {
  id: string;
  payplan_id: string;
  kind: "expense" | "saving";
  category_id: string | null;
  category_name: string | null;
  category_icon: string | null;
  label: string | null;
  icon: string | null;
  allocated_amount: string;
  sort_order: number;
  spent_amount: string;
};

export type PayplanItemRow = {
  id: string;
  payplanId: string;
  kind: "expense" | "saving";
  categoryId: string | null;
  name: string;
  icon: string | null;
  allocatedAmount: string;
  spentAmount: string;
  remainingAmount: string;
  preservedAmount: string;
  cutAmount: string;
  percentageBps: string;
  remainingPercentageBps: string;
  status: PayplanStatus;
  sortOrder: number;
};

export type PayplanSlipRow = {
  id: string;
  title: string;
  salaryAmount: string;
  paydayDate: string;
  nextPaydayDate: string;
  effectiveEndDate: string;
  totalSpent: string;
  remainingSalary: string;
  totalAllocated: string;
  totalExpenseAllocated: string;
  totalSavingAllocated: string;
  unallocatedSalary: string;
  percentageBps: string;
  remainingPercentageBps: string;
  status: PayplanStatus;
  expenseCount: number;
  savingCount: number;
  items: PayplanItemRow[];
};

export type PayplanListData = {
  totals: {
    totalIncome: string;
    totalRemaining: string;
  };
  slips: PayplanSlipRow[];
};

export type PayplanCategoryTransactionRow = {
  id: string;
  amountIdr: string;
  transactionAt: Date;
  note: string | null;
  accountName: string;
};

export type PayplanItemTransactionsData = {
  slip: {
    id: string;
    title: string;
    paydayDate: string;
    nextPaydayDate: string;
    effectiveEndDate: string;
  };
  item: PayplanItemRow;
  transactions: PayplanCategoryTransactionRow[];
};

function hydrateSlip(
  plan: RawPayplan,
  rawItems: RawPayplanItem[],
): PayplanSlipRow {
  const sortedItems = [...rawItems].sort(
    (left, right) => left.sort_order - right.sort_order || left.id.localeCompare(right.id),
  );
  const metrics = calculatePayplanSlipMetrics({
    salaryAmount: BigInt(plan.salary_amount),
    items: sortedItems.map((item) => ({
      id: item.id,
      kind: item.kind,
      allocatedAmount: BigInt(item.allocated_amount),
      spentAmount: BigInt(item.spent_amount),
    })),
  });

  const metricsById = new Map(metrics.items.map((item) => [item.id, item]));
  const items: PayplanItemRow[] = sortedItems.map((item) => {
    const itemMetrics = metricsById.get(item.id)!;
    return {
      id: item.id,
      payplanId: item.payplan_id,
      kind: item.kind,
      categoryId: item.category_id,
      name:
        item.kind === "expense"
          ? (item.category_name ?? "Category")
          : (item.label ?? "Saving"),
      icon: item.kind === "expense" ? item.category_icon : item.icon,
      allocatedAmount: item.allocated_amount,
      spentAmount: itemMetrics.spentAmount.toString(),
      remainingAmount: itemMetrics.remainingAmount.toString(),
      preservedAmount: itemMetrics.preservedAmount.toString(),
      cutAmount: itemMetrics.cutAmount.toString(),
      percentageBps: itemMetrics.percentageBps.toString(),
      remainingPercentageBps: itemMetrics.remainingPercentageBps.toString(),
      status: itemMetrics.status,
      sortOrder: item.sort_order,
    };
  });

  return {
    id: plan.id,
    title: plan.title,
    salaryAmount: plan.salary_amount,
    paydayDate: plan.payday_date,
    nextPaydayDate: plan.next_payday_date,
    effectiveEndDate: resolvePayplanEffectiveEndDate(plan.next_payday_date),
    totalSpent: metrics.totalSpent.toString(),
    remainingSalary: metrics.remainingSalary.toString(),
    totalAllocated: metrics.totalAllocated.toString(),
    totalExpenseAllocated: metrics.totalExpenseAllocated.toString(),
    totalSavingAllocated: metrics.totalSavingAllocated.toString(),
    unallocatedSalary: metrics.unallocatedSalary.toString(),
    percentageBps: metrics.percentageBps.toString(),
    remainingPercentageBps: metrics.remainingPercentageBps.toString(),
    status: metrics.status,
    expenseCount: items.filter((item) => item.kind === "expense").length,
    savingCount: items.filter((item) => item.kind === "saving").length,
    items,
  };
}

export async function listOwnedPayplans(
  userId: string,
  database: Database = db,
): Promise<PayplanListData> {
  const [plansResult, itemsResult] = await Promise.all([
    database.execute<RawPayplan>(sql`
      select
        id,
        title,
        salary_amount::text,
        payday_date::text,
        next_payday_date::text,
        created_at,
        updated_at
      from payplans
      where user_id = ${userId}
      order by payday_date desc, created_at desc, id desc
    `),
    database.execute<RawPayplanItem>(sql`
      select
        item.id,
        item.payplan_id,
        item.kind,
        item.category_id,
        category.name as category_name,
        category.icon as category_icon,
        item.label,
        item.icon,
        item.allocated_amount::text,
        item.sort_order,
        case
          when item.kind = 'expense' then coalesce((
            select sum(tx.amount)
            from transactions as tx
            where tx.user_id = ${userId}
              and tx.category_id = item.category_id
              and tx.type = 'expense'
              and tx.deleted_at is null
              and tx.transaction_at >= (plan.payday_date::timestamp at time zone 'Asia/Jakarta')
              and tx.transaction_at < (plan.next_payday_date::timestamp at time zone 'Asia/Jakarta')
          ), 0)
          else 0
        end::text as spent_amount
      from payplan_items as item
      inner join payplans as plan
        on plan.id = item.payplan_id
        and plan.user_id = ${userId}
      left join categories as category
        on category.id = item.category_id
        and category.user_id = ${userId}
      where item.user_id = ${userId}
      order by item.sort_order asc, item.id asc
    `),
  ]);

  const itemsByPlan = new Map<string, RawPayplanItem[]>();
  for (const item of itemsResult.rows) {
    const existing = itemsByPlan.get(item.payplan_id);
    if (existing) {
      existing.push(item);
    } else {
      itemsByPlan.set(item.payplan_id, [item]);
    }
  }

  const slips = plansResult.rows.map((plan) =>
    hydrateSlip(plan, itemsByPlan.get(plan.id) ?? []),
  );

  const totals = calculatePayplanTotals(
    slips.map((slip) => ({
      salaryAmount: BigInt(slip.salaryAmount),
      remainingSalary: BigInt(slip.remainingSalary),
    })),
  );

  return {
    totals: {
      totalIncome: totals.totalIncome.toString(),
      totalRemaining: totals.totalRemaining.toString(),
    },
    slips,
  };
}

export async function getOwnedPayplanDetail(
  userId: string,
  payplanId: string,
  database: Database = db,
): Promise<PayplanSlipRow | null> {
  const [planResult, itemsResult] = await Promise.all([
    database.execute<RawPayplan>(sql`
      select
        id,
        title,
        salary_amount::text,
        payday_date::text,
        next_payday_date::text,
        created_at,
        updated_at
      from payplans
      where id = ${payplanId}::uuid
        and user_id = ${userId}
      limit 1
    `),
    database.execute<RawPayplanItem>(sql`
      select
        item.id,
        item.payplan_id,
        item.kind,
        item.category_id,
        category.name as category_name,
        category.icon as category_icon,
        item.label,
        item.icon,
        item.allocated_amount::text,
        item.sort_order,
        case
          when item.kind = 'expense' then coalesce((
            select sum(tx.amount)
            from transactions as tx
            where tx.user_id = ${userId}
              and tx.category_id = item.category_id
              and tx.type = 'expense'
              and tx.deleted_at is null
              and tx.transaction_at >= (plan.payday_date::timestamp at time zone 'Asia/Jakarta')
              and tx.transaction_at < (plan.next_payday_date::timestamp at time zone 'Asia/Jakarta')
          ), 0)
          else 0
        end::text as spent_amount
      from payplan_items as item
      inner join payplans as plan
        on plan.id = item.payplan_id
        and plan.user_id = ${userId}
      left join categories as category
        on category.id = item.category_id
        and category.user_id = ${userId}
      where item.payplan_id = ${payplanId}::uuid
        and item.user_id = ${userId}
      order by item.sort_order asc, item.id asc
    `),
  ]);

  const plan = planResult.rows[0];
  if (!plan) return null;
  return hydrateSlip(plan, itemsResult.rows);
}

export async function getOwnedPayplanItemTransactions(
  userId: string,
  payplanId: string,
  itemId: string,
  database: Database = db,
): Promise<PayplanItemTransactionsData | null> {
  const detail = await getOwnedPayplanDetail(userId, payplanId, database);
  if (!detail) return null;

  const item = detail.items.find((entry) => entry.id === itemId);
  if (!item || item.kind !== "expense" || !item.categoryId) return null;

  const txResult = await database.execute<{
    id: string;
    amount: string;
    transaction_at: Date;
    note: string | null;
    account_name: string;
  }>(sql`
    select
      tx.id,
      tx.amount::text,
      tx.transaction_at,
      tx.note,
      account.name as account_name
    from transactions as tx
    inner join accounts as account
      on account.id = tx.account_id
      and account.user_id = ${userId}
    where tx.user_id = ${userId}
      and tx.category_id = ${item.categoryId}::uuid
      and tx.type = 'expense'
      and tx.deleted_at is null
      and tx.transaction_at >= (${detail.paydayDate}::timestamp at time zone 'Asia/Jakarta')
      and tx.transaction_at < (${detail.nextPaydayDate}::timestamp at time zone 'Asia/Jakarta')
    order by tx.transaction_at desc, tx.id desc
    limit 200
  `);

  return {
    slip: {
      id: detail.id,
      title: detail.title,
      paydayDate: detail.paydayDate,
      nextPaydayDate: detail.nextPaydayDate,
      effectiveEndDate: detail.effectiveEndDate,
    },
    item,
    transactions: txResult.rows.map((row) => ({
      id: row.id,
      amountIdr: row.amount,
      transactionAt: new Date(row.transaction_at),
      note: row.note,
      accountName: row.account_name,
    })),
  };
}
