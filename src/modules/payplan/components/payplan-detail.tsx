"use client";

import {
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import type { BudgetCategoryOption } from "@/modules/budgets/components/budget-picker-sheets";
import { resolveCategoryIcon } from "@/modules/categories/constants/category-icons";
import {
  deletePayplanItemAction,
  reorderPayplanItemsAction,
} from "../actions/payplan-actions";
import type { PayplanItemRow, PayplanSlipRow } from "../queries/payplans";
import {
  formatBps,
  formatCompactRange,
  formatSignedIdr,
} from "./payplan-format";
import { PayplanItemSheet } from "./payplan-item-sheet";
import { PayplanProgressBar } from "./payplan-progress-bar";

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

const actionRowClass =
  "flex min-h-[3.1rem] w-full cursor-pointer items-center gap-[.85rem] rounded-[1.12rem] border-0 bg-surface-subtle px-[.95rem] py-[.75rem] text-left text-[.92rem] font-medium text-foreground transition-colors hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-600";

type PendingNavigation = { kind: "href"; href: string } | { kind: "back" };

export function PayplanDetail({
  slip,
  categories,
}: {
  slip: PayplanSlipRow;
  categories: BudgetCategoryOption[];
}) {
  const router = useRouter();
  const toast = useToast();

  const [prevPropItems, setPrevPropItems] = useState(slip.items);
  const [orderedItems, setOrderedItems] = useState<PayplanItemRow[]>(slip.items);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [actionItem, setActionItem] = useState<PayplanItemRow | null>(null);
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PayplanItemRow | null>(null);
  const [deletingItem, setDeletingItem] = useState<PayplanItemRow | null>(null);
  const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(null);
  const [busy, startTransition] = useTransition();

  const itemRefs = useRef(new Map<string, HTMLLIElement>());
  const prevTopsRef = useRef<Map<string, number> | null>(null);
  const latestItemsRef = useRef<PayplanItemRow[]>(slip.items);
  const allowLeaveRef = useRef(false);

  if (prevPropItems !== slip.items) {
    setPrevPropItems(slip.items);
    setOrderedItems(slip.items);
  }

  const savedOrderKey = slip.items.map((item) => item.id).join(",");
  const currentOrderKey = orderedItems.map((item) => item.id).join(",");
  const hasUnsavedOrder =
    orderedItems.length === slip.items.length &&
    currentOrderKey !== savedOrderKey;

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

  const navigateAway = useCallback(
    (target: PendingNavigation) => {
      allowLeaveRef.current = true;
      if (target.kind === "href") {
        router.push(target.href);
        return;
      }
      if (window.history.length <= 1) {
        router.push("/payplan");
      } else {
        router.back();
      }
    },
    [router],
  );

  useEffect(() => {
    if (!hasUnsavedOrder) {
      allowLeaveRef.current = false;
      return;
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (allowLeaveRef.current) return;
      event.preventDefault();
    }

    function handleDocumentClick(event: MouseEvent) {
      if (allowLeaveRef.current || pendingNav !== null) return;
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const backButton = target.closest('button[aria-label^="Back to"]');
      if (backButton) {
        event.preventDefault();
        event.stopPropagation();
        setPendingNav({ kind: "back" });
        return;
      }

      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      try {
        const resolved = new URL(anchor.href, window.location.href);
        if (resolved.origin !== window.location.origin) return;
        const currentUrl = `${window.location.pathname}${window.location.search}`;
        const nextUrl = `${resolved.pathname}${resolved.search}`;
        if (nextUrl === currentUrl) return;
        event.preventDefault();
        event.stopPropagation();
        setPendingNav({ kind: "href", href: `${nextUrl}${resolved.hash}` });
      } catch {
        // Ignore malformed links.
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedOrder, pendingNav]);

  const slipRemainingPct = BigInt(slip.remainingPercentageBps);
  const slipProgress =
    Number(slipRemainingPct > 10_000n ? 10_000n : slipRemainingPct) / 100;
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

  function moveItemByOffset(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= orderedItems.length) return;
    captureItemPositions();
    const next = [...orderedItems];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    latestItemsRef.current = next;
    setOrderedItems(next);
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

  function confirmSaveOrderAndLeave() {
    const target = pendingNav;
    if (!target) return;
    const nextIds = orderedItems.map((item) => item.id);
    startTransition(async () => {
      const result = await reorderPayplanItemsAction({
        payplanId: slip.id,
        itemIds: nextIds,
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setPendingNav(null);
      navigateAway(target);
    });
  }

  function discardOrderAndLeave() {
    const target = pendingNav;
    if (!target) return;
    setOrderedItems(slip.items);
    latestItemsRef.current = slip.items;
    setPendingNav(null);
    navigateAway(target);
  }

  return (
    <div className="grid gap-[1.1rem]">
      <div className="min-w-0">
        <h2 className="m-0 truncate text-[1.12rem] font-semibold tracking-[-.02em] text-foreground">
          {slip.title}
        </h2>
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

        <strong
          className={cn(
            "min-w-0 text-center text-[1.28rem] font-semibold tracking-[-.03em] tabular-nums [overflow-wrap:anywhere]",
            remainingBig < 0n ? "text-[#bd3838]" : "text-foreground",
          )}
        >
          {formatSignedIdr(slip.remainingSalary)}
        </strong>

        <PayplanProgressBar
          progress={slipProgress}
          ariaLabel="Remaining salary progress"
          ariaValueText={`${formatBps(slipRemainingPct)} left`}
        />
      </section>

      <section
        aria-label="Slip summary"
        className="grid grid-cols-3 gap-[.35rem]"
      >
        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">Spent</p>
          <strong
            className={cn(
              "text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] tabular-nums [overflow-wrap:anywhere]",
              remainingBig < 0n ? "text-[#bd3838]" : "text-amount",
            )}
          >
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

      {orderedItems.length === 0 ? (
        <EmptyState message="No category budgets added to this slip yet." />
      ) : null}

      <ol className="m-0 grid list-none gap-[.85rem] p-0">
        {orderedItems.map((item, index) => {
          const remainingPct = BigInt(item.remainingPercentageBps);
          const progress =
            Number(remainingPct > 10_000n ? 10_000n : remainingPct) / 100;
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

          const headerInfo = (
            <div className="flex min-w-0 flex-1 items-center gap-[.7rem]">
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
          );

          const metricsAndBar = (
            <div className="grid gap-[.8rem]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[.78rem] tabular-nums">
                <span
                  className={cn(
                    "font-medium",
                    remainingPct === 0n ? "text-[#bd3838]" : "text-muted",
                  )}
                >
                  {formatBps(remainingPct)} left
                </span>
                {isExpense ? (
                  <div>
                    <span
                      className={cn(
                        "font-semibold",
                        BigInt(item.remainingAmount) < 0n
                          ? "text-[#bd3838]"
                          : "text-amount",
                      )}
                    >
                      {formatSignedIdr(item.remainingAmount)}
                    </span>
                    <span className="text-muted">
                      {" "}
                      / {formatIdr(item.allocatedAmount)}
                    </span>
                  </div>
                ) : (
                  <div>
                    <span
                      className={cn(
                        "font-semibold",
                        BigInt(item.cutAmount) > 0n
                          ? "text-[#bd3838]"
                          : "text-amount",
                      )}
                    >
                      {formatIdr(item.preservedAmount)}
                    </span>
                    <span className="text-muted">
                      {" "}
                      / {formatIdr(item.allocatedAmount)}
                    </span>
                  </div>
                )}
              </div>

              <PayplanProgressBar
                progress={progress}
                ariaLabel={`${item.name} progress`}
                ariaValueText={`${formatBps(remainingPct)} left`}
              />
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
                  "flex min-w-0 items-center gap-[.55rem] rounded-[1.3rem] border bg-surface p-[1rem] transition-shadow",
                  isDragging
                    ? "border-primary-600 shadow-[0_10px_24px_rgb(15_15_18/14%)]"
                    : "border-border",
                )}
              >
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

                <div className="grid min-w-0 flex-1 gap-[.85rem]">
                  <div className="flex items-start justify-between gap-2">
                    {isExpense ? (
                      <Link
                        href={`/payplan/${slip.id}/items/${item.id}`}
                        className="flex min-w-0 flex-1 items-center rounded-[.75rem] focus-visible:outline-2 focus-visible:outline-primary-600"
                      >
                        {headerInfo}
                      </Link>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center">
                        {headerInfo}
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={`Actions for ${item.name}`}
                      aria-haspopup="dialog"
                      className="grid size-[2.2rem] shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-surface-subtle text-foreground transition-colors hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-primary-600"
                      onClick={() => setActionItem(item)}
                    >
                      <MoreHorizontal size={17} aria-hidden="true" />
                    </button>
                  </div>

                  {isExpense ? (
                    <Link
                      href={`/payplan/${slip.id}/items/${item.id}`}
                      className="block rounded-[.75rem] focus-visible:outline-2 focus-visible:outline-primary-600"
                    >
                      {metricsAndBar}
                    </Link>
                  ) : (
                    metricsAndBar
                  )}
                </div>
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

      <BottomSheet
        open={actionItem !== null}
        onClose={() => setActionItem(null)}
        title={actionItem?.name ?? "Category options"}
        ariaLabel="Category options"
      >
        <div className="grid gap-[.55rem]">
          <button
            type="button"
            className={actionRowClass}
            onClick={() => {
              const target = actionItem;
              setActionItem(null);
              if (target) {
                setEditingItem(target);
                setItemSheetOpen(true);
              }
            }}
          >
            <Pencil size={18} aria-hidden="true" />
            <span>Edit category</span>
          </button>
          <button
            type="button"
            className={cn(actionRowClass, "text-[#bd3838]")}
            onClick={() => {
              const target = actionItem;
              setActionItem(null);
              if (target) setDeletingItem(target);
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
            <span>Delete category</span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={pendingNav !== null}
        onClose={() => setPendingNav(null)}
        title="Save category order?"
        ariaLabel="Save category order?"
      >
        <div className="grid gap-[1rem]">
          <p className="m-0 text-[.86rem] text-muted">
            You reordered categories in this PayPlan. Save the updated order
            before leaving this page?
          </p>
          <div className="grid grid-cols-2 gap-[.6rem]">
            <Button
              type="button"
              variant="ghost"
              className="border border-border bg-surface-subtle"
              disabled={busy}
              onClick={discardOrderAndLeave}
            >
              Discard changes
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={confirmSaveOrderAndLeave}
            >
              {busy ? "Saving..." : "Save order"}
            </Button>
          </div>
        </div>
      </BottomSheet>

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
    </div>
  );
}
