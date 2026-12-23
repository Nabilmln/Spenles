import "server-only";

import { and, count, desc, eq } from "drizzle-orm";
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

  const [rawRows, countRows] = await Promise.all([
    database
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
      .limit(pageSize)
      .offset(offset),
    database
      .select({ value: count() })
      .from(transactions)
      .innerJoin(categories, categoryJoin(userId))
      .where(where),
  ]);

  const rows: TransactionHistoryRow[] = rawRows.map((row) => ({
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

  const total = Number(countRows[0]?.value ?? 0);

  return {
    rows,
    total,
    totalPages: Math.ceil(total / pageSize),
    hasMore: total > page * pageSize,
  };
}
