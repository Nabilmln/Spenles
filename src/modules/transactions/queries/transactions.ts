import "server-only";

import {
  and,
  asc,
  eq,
  gte,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import type { Database } from "@/db/types";
import { conditionalSumSql } from "@/db/sql-helpers";
import { accounts, categories, transactions } from "@/db/schema";
import { getPeriodSavings } from "@/modules/accounts";
import { getDailyIncomeExpenseAggregates, monthIntervalForKey } from "@/modules/dashboard";
import { jakartaNowDate } from "@/lib/dates/jakarta";
import { buildMonthlyExpenseOverview } from "../services/expense-overview";
import type { TransactionFilters } from "../schemas/transaction-filters";
import { dateInterval } from "./transaction-search";

export async function getTransaction(userId: string, id: string) {
  const rows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId), isNull(transactions.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function getExpenseOverview(
  userId: string,
  database: Database = db,
) {
  const asOfDate = jakartaNowDate();
  const interval = monthIntervalForKey(asOfDate.slice(0, 7));
  const rows = await getDailyIncomeExpenseAggregates(userId, interval, database);
  const contract = buildMonthlyExpenseOverview(interval, rows);
  return {
    points: contract.points,
    totalIncome: contract.totalIncome,
    totalExpense: contract.totalExpense,
  };
}

export async function getTransactionOptions(
  userId: string,
  currentCategoryId?: string,
  database: Database = db,
) {
  const [ownedAccounts, ownedCategories] = await Promise.all([
    database.select({ id: accounts.id, name: accounts.name, type: accounts.type }).from(accounts).where(
      and(eq(accounts.userId, userId), eq(accounts.currency, "IDR")),
    ).orderBy(asc(accounts.name)),
    database.select({ id: categories.id, name: categories.name, type: categories.type, icon: categories.icon, color: categories.color }).from(categories).where(
      and(
        eq(categories.userId, userId),
        currentCategoryId
          ? or(eq(categories.status, "active"), eq(categories.id, currentCategoryId))
          : eq(categories.status, "active"),
      ),
    ).orderBy(asc(categories.name)),
  ]);
  return { accounts: ownedAccounts, categories: ownedCategories };
}

export async function getTransactionSummary(
  userId: string,
  filters: TransactionFilters,
  database: Database = db,
) {
  const interval = dateInterval(filters);
  const [totals, savings] = await Promise.all([
    database
      .select({
        income: conditionalSumSql(
          sql`${transactions.amount}`,
          sql`${transactions.type} = 'income'`,
        ),
        expense: conditionalSumSql(
          sql`${transactions.amount}`,
          sql`${transactions.type} = 'expense'`,
        ),
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          isNull(transactions.deletedAt),
          interval
            ? and(
                gte(transactions.transactionAt, interval.start),
                lt(transactions.transactionAt, interval.end),
              )
            : undefined,
        ),
      ),
    interval
      ? getPeriodSavings(userId, interval.start, interval.end, database)
      : Promise.resolve({ savedIn: 0n, savedOut: 0n, net: 0n }),
  ]);
  return {
    income: BigInt(totals[0]?.income ?? "0"),
    expense: BigInt(totals[0]?.expense ?? "0"),
    savings: savings.net,
  };
}
