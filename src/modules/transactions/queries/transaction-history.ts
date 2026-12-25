import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import type { Database } from "@/db/types";
import { accounts, categories, transactions } from "@/db/schema";
import type { TransactionFilters } from "../schemas/transaction-filters";
import { categoryJoin, conditions } from "./transaction-search";

export type TransactionHistoryRow = {
  id: string;
  type: "income" | "expense";
  amount: string;
  transactionAt: Date;
  note: string | null;
  categoryName: string;
  categoryId: string | null;
  categoryIcon: string | null;
  sourceAccountName: string | null;
  destinationAccountName: string | null;
};

export async function listTransactionHistory(
  userId: string,
  filters: TransactionFilters,
  database: Database = db,
) {
  const page = Math.max(filters.page, 1);
  const pageSize = filters.pageSize;
  const offset = (page - 1) * pageSize;
  const where = and(...conditions(userId, filters));

  // Fetch one extra row to determine whether another page exists without a separate COUNT(*).
  const rawRows = await database
    .select({
      id: transactions.id,
      type: transactions.type,
      amount: transactions.amount,
      transactionAt: transactions.transactionAt,
      note: transactions.note,
      categoryName: categories.name,
      categoryId: categories.id,
      categoryIcon: categories.icon,
    })
    .from(transactions)
    .innerJoin(categories, categoryJoin(userId))
    .innerJoin(
      accounts,
      and(
        eq(accounts.id, transactions.accountId),
        eq(accounts.userId, userId),
      ),
    )
    .where(where)
    .orderBy(desc(transactions.transactionAt), desc(transactions.id))
    .limit(pageSize + 1)
    .offset(offset);

  const hasMore = rawRows.length > pageSize;
  const pageRows = hasMore ? rawRows.slice(0, pageSize) : rawRows;

  const rows: TransactionHistoryRow[] = pageRows.map((row) => ({
    id: row.id,
    type: row.type,
    amount: row.amount.toString(),
    transactionAt: new Date(row.transactionAt),
    note: row.note,
    categoryName: row.categoryName,
    categoryId: row.categoryId,
    categoryIcon: row.categoryIcon,
    sourceAccountName: null,
    destinationAccountName: null,
  }));

  return {
    rows,
    hasMore,
  };
}
