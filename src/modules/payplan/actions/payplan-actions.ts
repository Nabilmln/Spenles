"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireSessionUser } from "@/lib/auth/require-session";
import {
  payplanIdSchema,
  payplanItemIdSchema,
  payplanItemInputSchema,
  payplanItemsArraySchema,
  payplanReorderSchema,
  payplanSlipSchema,
} from "../schemas/payplan";
import {
  addOwnedPayplanItem,
  createOwnedPayplan,
  deleteOwnedPayplan,
  deleteOwnedPayplanItem,
  reorderOwnedPayplanItems,
  updateOwnedPayplanItem,
  updateOwnedPayplanSlip,
} from "../services/payplan-mutations";

export type PayplanActionState = {
  error?: string;
  success?: string;
  createdId?: string;
  redirectTo?: string;
};

function invalidatePayplan(payplanId?: string) {
  revalidatePath("/payplan");
  if (payplanId) {
    revalidatePath(`/payplan/${payplanId}`);
  }
}

function parseSlipForm(formData: FormData) {
  return payplanSlipSchema.safeParse({
    title: formData.get("title"),
    salaryAmount: formData.get("salaryAmount"),
    paydayDate: formData.get("paydayDate"),
    nextPaydayDate: formData.get("nextPaydayDate"),
  });
}

function parseItemForm(formData: FormData) {
  return payplanItemInputSchema.safeParse({
    kind: formData.get("kind"),
    categoryId: formData.get("categoryId"),
    label: formData.get("label"),
    icon: formData.get("icon"),
    allocatedAmount: formData.get("allocatedAmount"),
  });
}

export async function createPayplanAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const parsedSlip = parseSlipForm(formData);
  if (!parsedSlip.success) {
    return { error: parsedSlip.error.issues[0]?.message };
  }

  let parsedItems: Array<{
    kind: "expense" | "saving";
    categoryId: string | null;
    label: string | null;
    icon: string | null;
    allocatedAmount: string;
  }> = [];

  const rawItems = formData.get("itemsJson");
  if (typeof rawItems === "string" && rawItems.trim().length > 0) {
    try {
      const json: unknown = JSON.parse(rawItems);
      const checked = payplanItemsArraySchema.safeParse(json);
      if (!checked.success) {
        return { error: checked.error.issues[0]?.message };
      }
      parsedItems = checked.data;
    } catch {
      return { error: "Invalid category allocations." };
    }
  }

  try {
    const result = await createOwnedPayplan(
      db,
      user.id,
      {
        title: parsedSlip.data.title,
        salaryAmount: BigInt(parsedSlip.data.salaryAmount),
        paydayDate: parsedSlip.data.paydayDate,
        nextPaydayDate: parsedSlip.data.nextPaydayDate,
      },
      parsedItems.map((item) => ({
        kind: item.kind,
        categoryId: item.categoryId,
        label: item.label,
        icon: item.icon,
        allocatedAmount: BigInt(item.allocatedAmount),
      })),
    );

    if (!result.ok) {
      return {
        error:
          result.reason === "duplicate"
            ? "Each expense category can only appear once per PayPlan."
            : "One or more selected categories are unavailable.",
      };
    }

    invalidatePayplan(result.id);
    return {
      success: "PayPlan saved.",
      createdId: result.id,
      redirectTo: `/payplan/${result.id}`,
    };
  } catch {
    return { error: "PayPlan could not be saved." };
  }
}

export async function updatePayplanSlipAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const id = payplanIdSchema.safeParse(formData.get("id"));
  const parsedSlip = parseSlipForm(formData);
  if (!id.success || !parsedSlip.success) {
    return {
      error: parsedSlip.success
        ? "PayPlan not found."
        : parsedSlip.error.issues[0]?.message,
    };
  }

  try {
    const updated = await updateOwnedPayplanSlip(db, user.id, id.data, {
      title: parsedSlip.data.title,
      salaryAmount: BigInt(parsedSlip.data.salaryAmount),
      paydayDate: parsedSlip.data.paydayDate,
      nextPaydayDate: parsedSlip.data.nextPaydayDate,
    });
    if (!updated) return { error: "PayPlan not found." };
  } catch {
    return { error: "PayPlan could not be updated." };
  }

  invalidatePayplan(id.data);
  return { success: "PayPlan updated." };
}

export async function deletePayplanAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const id = payplanIdSchema.safeParse(formData.get("id"));
  const redirectOnSuccess = formData.get("redirectTo") === "/payplan";
  if (!id.success) return { error: "PayPlan not found." };

  try {
    const deleted = await deleteOwnedPayplan(db, user.id, id.data);
    if (!deleted) return { error: "PayPlan not found." };
  } catch {
    return { error: "PayPlan could not be deleted." };
  }

  invalidatePayplan(id.data);
  return redirectOnSuccess
    ? { success: "PayPlan deleted.", redirectTo: "/payplan" }
    : { success: "PayPlan deleted." };
}

export async function addPayplanItemAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const payplanId = payplanIdSchema.safeParse(formData.get("payplanId"));
  const parsedItem = parseItemForm(formData);
  if (!payplanId.success || !parsedItem.success) {
    return {
      error: parsedItem.success
        ? "PayPlan not found."
        : parsedItem.error.issues[0]?.message,
    };
  }

  try {
    const result = await addOwnedPayplanItem(db, user.id, payplanId.data, {
      kind: parsedItem.data.kind,
      categoryId: parsedItem.data.categoryId,
      label: parsedItem.data.label,
      icon: parsedItem.data.icon,
      allocatedAmount: BigInt(parsedItem.data.allocatedAmount),
    });
    if (!result.ok) {
      return {
        error:
          result.reason === "duplicate"
            ? "That category is already in this PayPlan."
            : "Selected PayPlan or category is unavailable.",
      };
    }
  } catch {
    return { error: "Category allocation could not be added." };
  }

  invalidatePayplan(payplanId.data);
  return { success: "Category added to PayPlan." };
}

export async function updatePayplanItemAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const payplanId = payplanIdSchema.safeParse(formData.get("payplanId"));
  const itemId = payplanItemIdSchema.safeParse(formData.get("itemId"));
  const parsedItem = parseItemForm(formData);
  if (!payplanId.success || !itemId.success || !parsedItem.success) {
    return {
      error: parsedItem.success
        ? "PayPlan item not found."
        : parsedItem.error.issues[0]?.message,
    };
  }

  try {
    const result = await updateOwnedPayplanItem(
      db,
      user.id,
      payplanId.data,
      itemId.data,
      {
        kind: parsedItem.data.kind,
        categoryId: parsedItem.data.categoryId,
        label: parsedItem.data.label,
        icon: parsedItem.data.icon,
        allocatedAmount: BigInt(parsedItem.data.allocatedAmount),
      },
    );
    if (!result.ok) {
      return {
        error:
          result.reason === "duplicate"
            ? "That category is already in this PayPlan."
            : "PayPlan item or category is unavailable.",
      };
    }
  } catch {
    return { error: "Category allocation could not be updated." };
  }

  invalidatePayplan(payplanId.data);
  return { success: "Category updated." };
}

export async function deletePayplanItemAction(
  _state: PayplanActionState,
  formData: FormData,
): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const payplanId = payplanIdSchema.safeParse(formData.get("payplanId"));
  const itemId = payplanItemIdSchema.safeParse(formData.get("itemId"));
  if (!payplanId.success || !itemId.success) {
    return { error: "PayPlan item not found." };
  }

  try {
    const deleted = await deleteOwnedPayplanItem(
      db,
      user.id,
      payplanId.data,
      itemId.data,
    );
    if (!deleted) return { error: "PayPlan item not found." };
  } catch {
    return { error: "Category allocation could not be deleted." };
  }

  invalidatePayplan(payplanId.data);
  return { success: "Category removed from PayPlan." };
}

export async function reorderPayplanItemsAction(input: {
  payplanId: string;
  itemIds: string[];
}): Promise<PayplanActionState> {
  const user = await requireSessionUser();
  const parsed = payplanReorderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid item order." };
  }

  try {
    const ok = await reorderOwnedPayplanItems(
      db,
      user.id,
      parsed.data.payplanId,
      parsed.data.itemIds,
    );
    if (!ok) return { error: "Item order could not be saved." };
  } catch {
    return { error: "Item order could not be saved." };
  }

  invalidatePayplan(parsed.data.payplanId);
  return { success: "Order updated." };
}
