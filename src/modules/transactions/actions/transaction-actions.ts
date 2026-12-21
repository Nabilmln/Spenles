"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { preserveOrAttachNow, formatJakartaDate } from "@/lib/dates/jakarta";
import { requireSessionUser } from "@/lib/auth/require-session";
import { transactionIdSchema, transactionSchema } from "../schemas/transaction";
import {
  createOwnedTransaction,
  softDeleteOwnedTransaction,
  updateOwnedTransaction,
} from "../services/transaction-mutations";
import { getTransaction, getTransactionOptions, listTransactions } from "../queries/transactions";
import { listTransactionHistory } from "../queries/transaction-history";
import { transactionFilterSchema, type TransactionFilters } from "../schemas/transaction-filters";

export type TransactionActionState = { error?: string; success?: string; redirectTo?: string };

export async function getTransactionOptionsAction() {
  const user = await requireSessionUser();
  return getTransactionOptions(user.id);
}

export type TransactionEditPayload = {
  id: string;
  type: "income" | "expense";
  amount: string;
  accountId: string;
  categoryId: string;
  transactionAt: string;
  note: string;
};

export async function getTransactionForEditAction(id: string): Promise<TransactionEditPayload | null> {
  const user = await requireSessionUser();
  const parsedId = transactionIdSchema.safeParse(id);
  if (!parsedId.success) return null;
  const transaction = await getTransaction(user.id, parsedId.data);
  if (!transaction) return null;
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount.toString(),
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
    transactionAt: formatJakartaDate(transaction.transactionAt),
    note: transaction.note ?? "",
  };
}

export async function loadMoreTransactionHistoryAction(
  filters: TransactionFilters,
  page: number,
) {
  const user = await requireSessionUser();
  const parsed = transactionFilterSchema.safeParse({ ...filters, page });
  if (!parsed.success) return { rows: [], hasMore: false };
  const result = await listTransactionHistory(user.id, parsed.data);
  return {
    rows: result.rows,
    hasMore: result.hasMore,
  };
}

export async function loadMoreTransactionsAction(
  filters: TransactionFilters,
  page: number,
) {
  const user = await requireSessionUser();
  const parsed = transactionFilterSchema.safeParse({ ...filters, page });
  if (!parsed.success) return { rows: [], hasMore: false };
  const result = await listTransactions(user.id, parsed.data);
  return {
    rows: result.rows,
    hasMore: result.total > parsed.data.page * parsed.data.pageSize,
  };
}

function input(formData: FormData) {
  return {
    type: formData.get("type"),
    amount: formData.get("amount"),
    accountId: formData.get("accountId"),
    categoryId: formData.get("categoryId"),
    transactionAt: formData.get("transactionAt"),
    note: formData.get("note") ?? "",
  };
}

export async function createTransactionAction(
  _state: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const user = await requireSessionUser();
  const parsed = transactionSchema.safeParse(input(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const transactionAt = preserveOrAttachNow(parsed.data.transactionAt);
  if (!transactionAt) return { error: "Invalid transaction date." };
  try {
    const created = await createOwnedTransaction(db, user.id, {
      type: parsed.data.type,
      amount: BigInt(parsed.data.amount),
      accountId: parsed.data.accountId,
      categoryId: parsed.data.categoryId,
      transactionAt,
      note: parsed.data.note,
    });
    if (!created) {
      return { error: "The account or category is not available for this transaction." };
    }
  } catch {
    return { error: "Transaction could not be saved." };
  }
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
  return {
    success: parsed.data.type === "income" ? "Income recorded." : "Expense recorded.",
    redirectTo: "/transactions",
  };
}

export async function updateTransactionAction(
  _state: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const user = await requireSessionUser();
  const id = transactionIdSchema.safeParse(formData.get("id"));
  const parsed = transactionSchema.safeParse(input(formData));
  if (!id.success || !parsed.success) {
    return { error: parsed.success ? "Transaction not found." : parsed.error.issues[0]?.message };
  }
  const existing = await getTransaction(user.id, id.data);
  const transactionAt = preserveOrAttachNow(parsed.data.transactionAt, existing?.transactionAt);
  if (!transactionAt) return { error: "Invalid transaction date." };
  try {
    const updated = await updateOwnedTransaction(db, user.id, id.data, {
      type: parsed.data.type,
      amount: BigInt(parsed.data.amount),
      accountId: parsed.data.accountId,
      categoryId: parsed.data.categoryId,
      transactionAt,
      note: parsed.data.note,
    });
    if (!updated) {
      return { error: "Transaction not found or the selections are no longer available." };
    }
  } catch {
    return { error: "Transaction could not be updated." };
  }
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
  return { success: "Transaction updated.", redirectTo: "/transactions" };
}

export async function deleteTransactionAction(formData: FormData) {
  const user = await requireSessionUser();
  const id = transactionIdSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  const deleted = await softDeleteOwnedTransaction(db, user.id, id.data);
  if (!deleted) return;
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
}

export type TransactionEditState = { error?: string; success?: string };

export async function editTransactionFromHistoryAction(
  _state: TransactionEditState,
  formData: FormData,
): Promise<TransactionEditState> {
  const user = await requireSessionUser();
  const id = transactionIdSchema.safeParse(formData.get("id"));
  const parsed = transactionSchema.safeParse(input(formData));
  if (!id.success || !parsed.success) {
    return { error: parsed.success ? "Transaction not found." : parsed.error.issues[0]?.message };
  }
  const existing = await getTransaction(user.id, id.data);
  if (!existing) return { error: "Transaction not found." };
  const transactionAt = preserveOrAttachNow(parsed.data.transactionAt, existing.transactionAt);
  if (!transactionAt) return { error: "Invalid transaction date." };
  try {
    const updated = await updateOwnedTransaction(db, user.id, id.data, {
      type: parsed.data.type,
      amount: BigInt(parsed.data.amount),
      accountId: parsed.data.accountId,
      categoryId: parsed.data.categoryId,
      transactionAt,
      note: parsed.data.note,
    });
    if (!updated) {
      return { error: "Transaction not found or the selections are no longer available." };
    }
  } catch {
    return { error: "Transaction could not be updated." };
  }
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
  return { success: "Transaction updated successfully." };
}

export async function deleteTransactionFromHistoryAction(
  _state: TransactionEditState,
  formData: FormData,
): Promise<TransactionEditState> {
  const user = await requireSessionUser();
  const id = transactionIdSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: "Transaction not found." };
  try {
    const deleted = await softDeleteOwnedTransaction(db, user.id, id.data);
    if (!deleted) return { error: "Transaction not found or no longer available." };
  } catch {
    return { error: "Transaction could not be deleted." };
  }
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
  return { success: "Transaction deleted successfully." };
}

export async function deleteTransactionHistoryByIdAction(
  id: string,
): Promise<{ ok: boolean }> {
  const user = await requireSessionUser();
  const parsedId = transactionIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false };
  try {
    const deleted = await softDeleteOwnedTransaction(db, user.id, parsedId.data);
    if (!deleted) return { ok: false };
  } catch {
    return { ok: false };
  }
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/payplan");
  revalidatePath("/dashboard");
  return { ok: true };
}
