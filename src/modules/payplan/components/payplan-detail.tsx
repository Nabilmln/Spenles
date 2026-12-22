"use client";

import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Copy,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import type { BudgetCategoryOption } from "@/modules/budgets/components/budget-picker-sheets";
import { resolveCategoryIcon } from "@/modules/categories/constants/category-icons";
import {
  deletePayplanAction,
  deletePayplanItemAction,
  reorderPayplanItemsAction,
} from "../actions/payplan-actions";
import type { PayplanItemRow, PayplanSlipRow } from "../queries/payplans";
import { formatBps, formatCompactRange, formatSignedIdr } from "./payplan-format";
import { PayplanItemSheet } from "./payplan-item-sheet";
import { PayplanSlipSheet, type PayplanSlipSheetMode } from "./payplan-slip-sheet";

const expenseWarningSuffix = {
  safe: "",
  warning: " · Near limit",
  exceeded: " · Over budget",
};

const savingWarningSuffix = {
  safe: "",
  warning: " · Reduced",
  exceeded: " · Depleted",
};

export function PayplanDetail({
  slip,
  categories,
}: {
  slip: PayplanSlipRow;
  categories: BudgetCategoryOption[];
}) {
  const router = useRouter();
  const toast = useToast();

  const [editMode, setEditMode] = useState(false);
  const [prevPropItems, setPrevPropItems] = useState(slip.items);
  const [orderedItems, setOrderedItems] = useState<PayplanItemRow[]>(slip.items);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [slipSheetMode, setSlipSheetMode] = useState<PayplanSlipSheetMode | null>(
    null,
  );
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PayplanItemRow | null>(null);
  const [deletingItem, setDeletingItem] = useState<PayplanItemRow | null>(null);
  const [deleteSlipOpen, setDeleteSlipOpen] = useState(false);
  const [busy, startTransition] = useTransition();

  const itemRefs = useRef(new Map<string, HTMLLIElement>());
  const prevTopsRef = useRef<Map<string, number> | null>(null);
  const dragInitialIdsRef = useRef<string[]>([]);
  const latestItemsRef = useRef<PayplanItemRow[]>(slip.items);

  if (prevPropItems !== slip.items) {
    setPrevPropItems(slip.items);
    setOrderedItems(slip.items);
  }

  function captureItemPositions() {
    const tops = new Map<string, number>();
    for (const [id, el] of itemRefs.current.entries()) {
      tops.set(id, el.getBoundingClientRect().top);
    }
    prevTopsRef.current = tops;
  }

  useLayoutEffect(() => {
    const prevTops = prevTopsRef.current;
    if (!prevTops) return;
    prevTopsRef.current = null;

    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    for (const [id, el] of itemRefs.current.entries()) {
      const prevTop = prevTops.get(id);
      if (prevTop === undefined) continue;
      const deltaY = prevTop - el.getBoundingClientRect().top;
      if (Math.abs(deltaY) < 1) continue;
      el.style.transition = "none";
      el.style.transform = `translateY(${deltaY}px)`;
      el.getBoundingClientRect();
      el.style.transition = "transform 220ms cubic-bezier(0.2, 0, 0, 1)";
      el.style.transform = "";
    }
  }, [orderedItems]);

  const slipPercent = BigInt(slip.percentageBps);
  const slipProgress =
    Number(slipPercent > 10_000n ? 10_000n : slipPercent) / 100;
  const remainingBig = BigInt(slip.remainingSalary);
  const unallocatedBig = BigInt(slip.unallocatedSalary);
  const availableBudgetForItem = (
    BigInt(slip.salaryAmount) -
    (BigInt(slip.totalAllocated) -
      (editingItem ? BigInt(editingItem.allocatedAmount) : 0n))
  ).toString();

  const editCategories =
    editingItem?.kind === "expense" &&
    editingItem.categoryId &&
    !categories.some((cat) => cat.id === editingItem.categoryId)
      ? [
          {
            id: editingItem.categoryId,
            name: editingItem.name,
            icon: editingItem.icon,
          },
          ...categories,
        ]
      : categories;

  function persistOrder(nextItems: PayplanItemRow[], previousItems: PayplanItemRow[]) {
    const nextIds = nextItems.map((item) => item.id);
    startTransition(async () => {
      const result = await reorderPayplanItemsAction({
        payplanId: slip.id,
        itemIds: nextIds,
      });
      if (result.error) {
        setOrderedItems(previousItems);
        latestItemsRef.current = previousItems;
        toast.error(result.error);
      } else {
        router.refresh();
      }
    });
  }

  function moveItemByOffset(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= orderedItems.length) return;
    captureItemPositions();
    const previous = orderedItems;
    const next = [...orderedItems];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setOrderedItems(next);
    latestItemsRef.current = next;
    persistOrder(next, previous);
  }

  function handleGripPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    itemId: string,
  ) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(itemId);
    latestItemsRef.current = orderedItems;
    dragInitialIdsRef.current = orderedItems.map((item) => item.id);
  }

  function handleGripPointerMove(
    event: React.PointerEvent<HTMLButtonElement>,
    itemId: string,
  ) {
    if (draggingId !== itemId) return;
    const currentList = latestItemsRef.current;
    const currentIndex = currentList.findIndex((item) => item.id === itemId);
    if (currentIndex === -1) return;

    const pointerY = event.clientY;
    let targetIndex = currentIndex;

    for (let idx = 0; idx < currentList.length; idx += 1) {
      if (idx === currentIndex) continue;
      const el = itemRefs.current.get(currentList[idx].id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (idx < currentIndex && pointerY < midY) {
        targetIndex = idx;
        break;
      }
      if (idx > currentIndex && pointerY > midY) {
        targetIndex = idx;
      }
    }

    if (targetIndex !== currentIndex) {
      captureItemPositions();
      const next = [...currentList];
      const [moved] = next.splice(currentIndex, 1);
      next.splice(targetIndex, 0, moved);
      latestItemsRef.current = next;
      setOrderedItems(next);
    }
  }

  function handleGripPointerEnd(itemId: string) {
    if (draggingId !== itemId) return;
    setDraggingId(null);
    const finalItems = latestItemsRef.current;
    const finalIds = finalItems.map((item) => item.id);
    const initialIds = dragInitialIdsRef.current;
    const changed = finalIds.some((id, idx) => id !== initialIds[idx]);
    if (changed) {
      const previousItems = initialIds
        .map((id) => finalItems.find((item) => item.id === id))
        .filter((item): item is PayplanItemRow => Boolean(item));
      persistOrder(finalItems, previousItems);
    }
  }

  function confirmDeleteItem() {
    const item = deletingItem;
    if (!item) return;
    startTransition(async () => {
      const fd = new FormData();
      fd.set("payplanId", slip.id);
      fd.set("itemId", item.id);
      const result = await deletePayplanItemAction({}, fd);
      if (result.success) {
        toast.success(result.success);
        setDeletingItem(null);
        router.refresh();
      } else {
        toast.error(result.error ?? "Category could not be removed.");
      }
    });
  }

  function confirmDeleteSlip() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", slip.id);
      fd.set("redirectTo", "/payplan");
      const result = await deletePayplanAction({}, fd);
      if (result.success) {
        toast.success(result.success);
        setDeleteSlipOpen(false);
        router.push("/payplan");
        router.refresh();
      } else {
        toast.error(result.error ?? "PayPlan could not be deleted.");
      }
    });
  }

  return (
    <div className="grid gap-[1.1rem]">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[1.12rem] font-semibold tracking-[-.02em] text-foreground">
            {slip.title}
          </h2>
        </div>

        <Button
          type="button"
          variant={editMode ? "primary" : "ghost"}
          className={cn(
            "shrink-0 gap-[.35rem]",
            !editMode && "border border-border bg-surface",
          )}
          onClick={() => setEditMode((current) => !current)}
        >
          <Pencil size={15} aria-hidden="true" />
          {editMode ? "Done" : "Edit"}
        </Button>
      </div>

      <section
        aria-label="Primary salary"
        className="grid gap-[.85rem] rounded-[1.3rem] border border-border bg-surface p-[1.05rem]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[.75rem] font-medium text-muted">
            Primary Salary
          </span>
          <span className="shrink-0 text-[.74rem] font-medium text-muted tabular-nums">
            {formatCompactRange(slip.paydayDate, slip.effectiveEndDate)}
          </span>
        </div>

        <strong className="min-w-0 text-[1.28rem] font-semibold tracking-[-.03em] text-foreground tabular-nums [overflow-wrap:anywhere]">
          {formatIdr(slip.salaryAmount)}
        </strong>

        <div
          className="budget-progress-track"
          role="progressbar"
          aria-label="PayPlan salary usage"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={slipProgress}
          aria-valuetext={`${formatBps(slipPercent)} used`}
        >
          <span
            className="budget-progress-fill"
            style={{ width: `${slipProgress}%` }}
          />
          {slipProgress > 0 ? (
            <span
              className="budget-progress-thumb"
              style={{
                left: `clamp(4px, calc(${slipProgress}% - 7px), calc(100% - 18px))`,
              }}
            />
          ) : null}
        </div>
      </section>

      <section
        aria-label="Slip summary"
        className="grid grid-cols-3 gap-[.35rem]"
      >
        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">Spent</p>
          <strong className="text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] text-amount tabular-nums [overflow-wrap:anywhere]">
            {formatIdr(slip.totalSpent)}
          </strong>
        </article>

        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">Remaining</p>
          <strong
            className={cn(
              "text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] tabular-nums [overflow-wrap:anywhere]",
              remainingBig < 0n ? "text-[#bd3838]" : "text-foreground",
            )}
          >
            {formatSignedIdr(slip.remainingSalary)}
          </strong>
        </article>

        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">
            Unallocated
          </p>
          <strong
            className={cn(
              "text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] tabular-nums [overflow-wrap:anywhere]",
              unallocatedBig < 0n ? "text-[#bd3838]" : "text-foreground",
            )}
          >
            {formatSignedIdr(slip.unallocatedSalary)}
          </strong>
        </article>
      </section>

      {editMode ? (
        <section
          aria-label="Slip actions"
          className="grid gap-[.6rem] rounded-[1.15rem] border border-border bg-surface p-[.9rem]"
        >
          <p className="m-0 text-[.76rem] font-medium text-muted">
            Slip settings
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              className="gap-1.5 border border-border bg-surface-subtle"
              onClick={() => setSlipSheetMode({ kind: "edit", slip })}
            >
              <Pencil size={14} aria-hidden="true" />
              Edit slip info
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="gap-1.5 border border-border bg-surface-subtle"
              onClick={() => setSlipSheetMode({ kind: "duplicate", source: slip })}
            >
              <Copy size={14} aria-hidden="true" />
              Duplicate slip
            </Button>
            <Button
              type="button"
              variant="danger"
              className="gap-1.5"
              onClick={() => setDeleteSlipOpen(true)}
            >
              <Trash2 size={14} aria-hidden="true" />
              Delete slip
            </Button>
          </div>
        </section>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-[.8rem] font-medium text-muted">
          Categories ({orderedItems.length})
        </p>
        <span className="text-[.74rem] text-muted tabular-nums">
          Remaining to allocate:{" "}
          <strong
            className={cn(
              "font-medium",
              unallocatedBig < 0n ? "text-[#bd3838]" : "text-foreground",
            )}
          >
            {formatSignedIdr(slip.unallocatedSalary)}
          </strong>
        </span>
      </div>

      <ol className="m-0 grid list-none gap-[.85rem] p-0">
        {orderedItems.map((item, index) => {
            const percent = BigInt(item.percentageBps);
            const progress =
              Number(percent > 10_000n ? 10_000n : percent) / 100;
            const iconElement = createElement(
              resolveCategoryIcon(
                item.categoryId ?? item.id,
                item.name,
                item.icon,
              ),
              { size: 18, "aria-hidden": true },
            );
            const isExpense = item.kind === "expense";
            const isDragging = draggingId === item.id;

            const cardBody = (
              <div className="grid min-w-0 flex-1 gap-[.85rem]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-[.7rem]">
                    <span className="grid size-[2.45rem] shrink-0 place-items-center rounded-full bg-surface-subtle text-foreground">
                      {iconElement}
                    </span>
                    <div className="min-w-0">
                      <h3 className="m-0 truncate text-[.96rem] font-semibold tracking-[-.02em] text-foreground">
                        {item.name}
                      </h3>
                      <p
                        className={cn(
                          "m-0 mt-[.15rem] text-[.72rem] font-medium",
                          item.status === "exceeded"
                            ? "text-[#bd3838]"
                            : item.status === "warning"
                              ? "text-[#97600c]"
                              : "text-muted",
                        )}
                      >
                        {isExpense
                          ? `Expense${expenseWarningSuffix[item.status]}`
                          : `Saving${savingWarningSuffix[item.status]}`}
                      </p>
                    </div>
                  </div>

                  {!editMode && isExpense ? (
                    <ChevronRight
                      size={18}
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-muted"
                    />
                  ) : null}
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[.78rem] tabular-nums">
                  {isExpense ? (
                    <>
                      <span
                        className={cn(
                          "font-medium",
                          BigInt(item.remainingAmount) < 0n
                            ? "text-[#bd3838]"
                            : "text-muted",
                        )}
                      >
                        Left: {formatSignedIdr(item.remainingAmount)}
                      </span>
                      <div>
                        <span className="font-semibold text-amount">
                          {formatIdr(item.spentAmount)}
                        </span>
                        <span className="text-muted">
                          {" "}
                          / {formatIdr(item.allocatedAmount)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <span
                        className={cn(
                          "font-medium",
                          BigInt(item.cutAmount) > 0n
                            ? "text-[#bd3838]"
                            : "text-muted",
                        )}
                      >
                        {BigInt(item.cutAmount) > 0n
                          ? `Cut: ${formatIdr(item.cutAmount)}`
                          : "Protected"}
                      </span>
                      <div>
                        <span className="font-semibold text-amount">
                          {formatIdr(item.preservedAmount)}
                        </span>
                        <span className="text-muted">
                          {" "}
                          / {formatIdr(item.allocatedAmount)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div
                  className="budget-progress-track"
                  role="progressbar"
                  aria-label={`${item.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  aria-valuetext={`${formatBps(percent)}`}
                >
                  <span
                    className="budget-progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                  {progress > 0 ? (
                    <span
                      className="budget-progress-thumb"
                      style={{
                        left: `clamp(4px, calc(${progress}% - 7px), calc(100% - 18px))`,
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );

            return (
              <li
                key={item.id}
                ref={(el) => {
                  if (el) {
                    itemRefs.current.set(item.id, el);
                  } else {
                    itemRefs.current.delete(item.id);
                  }
                }}
                className="min-w-0"
              >
                <article
                  className={cn(
                    "grid min-w-0 gap-[.75rem] rounded-[1.3rem] border bg-surface p-[1rem] transition-shadow",
                    isDragging
                      ? "border-primary-600 shadow-[0_10px_24px_rgb(15_15_18/14%)]"
                      : "border-border",
                  )}
                >
                  <div className="flex items-center gap-[.55rem]">
                    <button
                      type="button"
                      aria-label={`Reorder ${item.name}`}
                      style={{ touchAction: "none" }}
                      onPointerDown={(e) => handleGripPointerDown(e, item.id)}
                      onPointerMove={(e) => handleGripPointerMove(e, item.id)}
                      onPointerUp={() => handleGripPointerEnd(item.id)}
                      onPointerCancel={() => handleGripPointerEnd(item.id)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          moveItemByOffset(index, -1);
                        } else if (e.key === "ArrowDown") {
                          e.preventDefault();
                          moveItemByOffset(index, 1);
                        }
                      }}
                      className="grid size-7 shrink-0 cursor-grab touch-none place-items-center border-0 bg-transparent p-0 text-muted hover:text-foreground active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary-600"
                    >
                      <GripVertical size={18} aria-hidden="true" />
                    </button>

                    {!editMode && isExpense ? (
                      <Link
                        href={`/payplan/${slip.id}/items/${item.id}`}
                        className="min-w-0 flex-1 rounded-[.75rem] focus-visible:outline-2 focus-visible:outline-primary-600"
                      >
                        {cardBody}
                      </Link>
                    ) : (
                      <div className="min-w-0 flex-1">{cardBody}</div>
                    )}
                  </div>

                  {editMode ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-[.65rem]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Move ${item.name} up`}
                          disabled={index === 0 || busy}
                          onClick={() => moveItemByOffset(index, -1)}
                          className="grid size-8 cursor-pointer place-items-center rounded-full border border-border bg-surface-subtle text-foreground disabled:opacity-40"
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.name} down`}
                          disabled={index === orderedItems.length - 1 || busy}
                          onClick={() => moveItemByOffset(index, 1)}
                          className="grid size-8 cursor-pointer place-items-center rounded-full border border-border bg-surface-subtle text-foreground disabled:opacity-40"
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-8! border border-border bg-surface-subtle px-3! text-[.76rem]! gap-1"
                          onClick={() => {
                            setEditingItem(item);
                            setItemSheetOpen(true);
                          }}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          className="h-8! px-3! text-[.76rem]! gap-1"
                          onClick={() => setDeletingItem(item)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </article>
              </li>
            );
          })}

          <li className="min-w-0">
            <button
              type="button"
              aria-label="Add category budget"
              onClick={() => {
                setEditingItem(null);
                setItemSheetOpen(true);
              }}
              className="grid min-h-[7rem] w-full cursor-pointer place-items-center gap-2 rounded-[1.3rem] border-2 border-dashed border-border bg-surface/65 p-5 text-muted transition-colors hover:border-primary-500 hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <span className="grid size-11 place-items-center rounded-full bg-primary-600 text-white shadow-sm">
                <Plus size={20} aria-hidden="true" />
              </span>
              <span className="text-[.8rem] font-medium">
                {orderedItems.length === 0
                  ? "Add category budget"
                  : "New Category Budget"}
              </span>
            </button>
          </li>
        </ol>

      <PayplanSlipSheet
        mode={slipSheetMode}
        categories={categories}
        onClose={() => setSlipSheetMode(null)}
      />

      <PayplanItemSheet
        open={itemSheetOpen}
        payplanId={slip.id}
        initial={editingItem}
        categories={editCategories}
        availableBudget={availableBudgetForItem}
        onClose={() => {
          setItemSheetOpen(false);
          setEditingItem(null);
        }}
      />

      <ConfirmDialog
        open={deletingItem !== null}
        title="Remove category from PayPlan?"
        message={`Remove ${deletingItem?.name ?? "this item"} from ${slip.title}? Recorded transactions in this category will not be deleted.`}
        confirmLabel="Remove category"
        pending={busy}
        onConfirm={confirmDeleteItem}
        onClose={() => setDeletingItem(null)}
      />

      <ConfirmDialog
        open={deleteSlipOpen}
        title="Delete entire PayPlan slip?"
        message={`Delete "${slip.title}" and all of its category allocations? Your recorded transactions remain intact.`}
        confirmLabel="Delete slip"
        pending={busy}
        onConfirm={confirmDeleteSlip}
        onClose={() => setDeleteSlipOpen(false)}
      />
    </div>
  );
}
