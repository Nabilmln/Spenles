import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Database } from "@/db/types";
import { conditionalSumSql } from "@/db/sql-helpers";
import type { DateInterval, RecentDashboardTransaction } from "../types/dashboard";

type RecentRow = {
  id: string;
  type: "income" | "expense";
  amount: string;
  transaction_at: Date;
  note: string | null;
  account_name: string;
  category_name: string;
  category_id: string;
  category_icon: string | null;
};

type IncomeExpensePeriodRow = {
  period: string;
  income: string;
  expense: string;
};

export async function getRecentActivityTransactions(
  authenticatedUserId: string,
  interval: DateInterval | null = null,
  database: Database = db,
) {
  const result = await database.execute<RecentRow>(sql`
    select
      owned_transaction.id,
      owned_transaction.type,
      owned_transaction.amount::text as amount,
      owned_transaction.transaction_at,
      owned_transaction.note,
      owned_account.name as account_name,
      owned_category.name as category_name,
      owned_category.id as category_id,
      owned_category.icon as category_icon
    from transactions as owned_transaction
    inner join accounts as owned_account
      on owned_account.id = owned_transaction.account_id
      and owned_account.user_id = ${authenticatedUserId}
    inner join categories as owned_category
      on owned_category.id = owned_transaction.category_id
      and owned_category.user_id = ${authenticatedUserId}
    where owned_transaction.user_id = ${authenticatedUserId}
      and owned_transaction.deleted_at is null
      ${interval
        ? sql`and owned_transaction.transaction_at >= ${interval.start}
            and owned_transaction.transaction_at < ${interval.end}`
        : sql``}
    order by
      owned_transaction.transaction_at desc,
      owned_transaction.id desc
    limit 5
  `);

  return result.rows.map(
    (row): RecentDashboardTransaction => ({
      id: row.id,
      type: row.type,
      amountIdr: row.amount,
      transactionAt: new Date(row.transaction_at),
      note: row.note,
      accountName: row.account_name,
      categoryName: row.category_name,
      categoryId: row.category_id,
      categoryIcon: row.category_icon,
    }),
  );
}

export async function getDailyIncomeExpenseAggregates(
  authenticatedUserId: string,
  interval: DateInterval,
  database: Database = db,
) {
  const result = await database.execute<IncomeExpensePeriodRow>(sql`
    select
      to_char(
        timezone('Asia/Jakarta', transaction_at),
        'YYYY-MM-DD'
      ) as period,
      ${conditionalSumSql(
        sql`amount`,
        sql`type = 'income'`,
      )} as income,
      ${conditionalSumSql(
        sql`amount`,
        sql`type = 'expense'`,
      )} as expense
    from transactions
    where user_id = ${authenticatedUserId}
      and deleted_at is null
      and transaction_at >= ${interval.start}
      and transaction_at < ${interval.end}
    group by to_char(
      timezone('Asia/Jakarta', transaction_at),
      'YYYY-MM-DD'
    )
    order by to_char(
      timezone('Asia/Jakarta', transaction_at),
      'YYYY-MM-DD'
    )
  `);

  return result.rows.map((row) => ({
    period: row.period,
    income: BigInt(row.income),
    expense: BigInt(row.expense),
  }));
}
