"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, MoreHorizontal, Pencil, Plus, Trash2, WalletCards } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatRangeLong } from "@/lib/dates/format-id";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import type { BudgetCategoryOption } from "@/modules/budgets/components/budget-picker-sheets";
import { deletePayplanAction } from "../actions/payplan-actions";
import type { PayplanListData, PayplanSlipRow } from "../queries/payplans";
import { formatBps, formatSignedIdr } from "./payplan-format";
import { PayplanSlipSheet, type PayplanSlipSheetMode } from "./payplan-slip-sheet";
import { PayplanSummaryCard } from "./payplan-summary-card";

const statusLabel = {
  safe: "On track",
  warning: "Near salary",
  exceeded: "Over salary",
};

const actionRowClass =
  "flex min-h-[3.1rem] w-full cursor-pointer items-center gap-[.85rem] rounded-[1.12rem] border-0 bg-surface-subtle px-[.95rem] py-[.75rem] text-left text-[.92rem] font-medium text-foreground transition-colors hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-600";

export function PayplanList({
  data,
  categories,
}: {
  data: PayplanListData;
  categories: BudgetCategoryOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [sheetMode, setSheetMode] = useState<PayplanSlipSheetMode | null>(null);
  const [actionSlip, setActionSlip] = useState<PayplanSlipRow | null>(null);
  const [deleteSlip, setDeleteSlip] = useState<PayplanSlipRow | null>(null);
  const [deleting, startDeleting] = useTransition();

  function confirmDelete() {
    const id = deleteSlip?.id;
    if (!id) return;
    startDeleting(async () => {
      const fd = new FormData();
      fd.set("id", id);
      const result = await deletePayplanAction({}, fd);
      if (result.success) {
        toast.success(result.success);
        setDeleteSlip(null);
        router.refresh();
      } else {
        toast.error(result.error ?? "PayPlan could not be deleted.");
      }
    });
  }

  return (
    <div className="grid gap-[1.15rem]">
      <PayplanSummaryCard
        totalIncome={data.totals.totalIncome}
        totalRemaining={data.totals.totalRemaining}
      />

      <ol className="m-0 grid list-none gap-[.9rem] p-0">
        {data.slips.map((slip) => {
          const remainingPct = BigInt(slip.remainingPercentageBps);
          const progress =
            Number(remainingPct > 10_000n ? 10_000n : remainingPct) / 100;
          const remainingBig = BigInt(slip.remainingSalary);
          const isOver = remainingBig < 0n;

          return (
            <li key={slip.id} className="min-w-0">
              <article className="grid min-w-0 gap-[.9rem] rounded-[1.3rem] border border-border bg-surface p-[1.05rem] transition-colors hover:border-primary-300">
                <header className="flex items-start justify-between gap-2">
                  <Link
                    href={`/payplan/${slip.id}`}
                    className="flex min-w-0 flex-1 items-start gap-[.75rem] rounded-[.75rem] focus-visible:outline-2 focus-visible:outline-primary-600"
                  >
                    <span className="grid size-[2.6rem] shrink-0 place-items-center rounded-full bg-surface-subtle text-foreground">
                      <WalletCards size={20} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="m-0 truncate text-[1rem] font-semibold tracking-[-.02em] text-foreground">
                        {slip.title}
                      </h2>
                      <p className="m-0 mt-[.2rem] text-[.72rem] text-muted">
                        {formatRangeLong(slip.paydayDate, slip.effectiveEndDate)}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Actions for ${slip.title}`}
                    aria-haspopup="dialog"
                    className="grid size-[2.4rem] shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-surface-subtle text-foreground transition-colors hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-primary-600"
                    onClick={() => setActionSlip(slip)}
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                </header>

                <Link
                  href={`/payplan/${slip.id}`}
                  className="grid gap-[.85rem] rounded-[.75rem] focus-visible:outline-2 focus-visible:outline-primary-600"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 tabular-nums">
                    <span
                      className={cn(
                        "text-[.74rem] font-medium",
                        slip.status === "exceeded"
                          ? "text-[#bd3838]"
                          : slip.status === "warning"
                            ? "text-[#97600c]"
                            : "text-muted",
                      )}
                    >
                      {statusLabel[slip.status]}
                    </span>
                    <div className="flex flex-wrap items-baseline justify-end gap-x-[.3rem] gap-y-[.15rem] text-[.79rem]">
                      <span
                        className={cn(
                          "font-semibold",
                          isOver ? "text-[#bd3838]" : "text-amount",
                        )}
                      >
                        {formatSignedIdr(slip.remainingSalary)}
                      </span>
                      <span className="text-muted">
                        / {formatIdr(slip.salaryAmount)}
                      </span>
                      <span className="ml-1 text-muted">
                        {formatBps(remainingPct)} left
                      </span>
                    </div>
                  </div>

                  <div
                    className="budget-progress-track"
                    role="progressbar"
                    aria-label={`Remaining salary progress for ${slip.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    aria-valuetext={`${formatBps(remainingPct)} left`}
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

                  <div className="flex items-center justify-between gap-2 text-[.75rem] tabular-nums">
                    <span className="text-muted">
                      {slip.expenseCount} expense · {slip.savingCount} saving
                    </span>
                    <span className="text-muted">
                      Spent: {formatIdr(slip.totalSpent)}
                    </span>
                  </div>
                </Link>
              </article>
            </li>
          );
        })}

        <li className="min-w-0">
          <button
            type="button"
            aria-label="Add PayPlan slip"
            onClick={() => setSheetMode({ kind: "create" })}
            className="grid min-h-[7.25rem] w-full cursor-pointer place-items-center gap-2 rounded-[1.3rem] border-2 border-dashed border-border bg-surface/65 p-5 text-muted transition-colors hover:border-primary-500 hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            <span className="grid size-11 place-items-center rounded-full bg-primary-600 text-white shadow-sm">
              <Plus size={20} aria-hidden="true" />
            </span>
            <span className="text-[.8rem] font-medium">New PayPlan Slip</span>
          </button>
        </li>
      </ol>

      <BottomSheet
        open={actionSlip !== null}
        onClose={() => setActionSlip(null)}
        title={actionSlip?.title ?? "PayPlan options"}
        ariaLabel="PayPlan options"
      >
        <div className="grid gap-[.55rem]">
          <button
            type="button"
            className={actionRowClass}
            onClick={() => {
              const target = actionSlip;
              setActionSlip(null);
              if (target) setSheetMode({ kind: "duplicate", source: target });
            }}
          >
            <Copy size={18} aria-hidden="true" />
            <span>Duplicate slip</span>
          </button>
          <button
            type="button"
            className={actionRowClass}
            onClick={() => {
              const target = actionSlip;
              setActionSlip(null);
              if (target) setSheetMode({ kind: "edit", slip: target });
            }}
          >
            <Pencil size={18} aria-hidden="true" />
            <span>Edit slip</span>
          </button>
          <button
            type="button"
            className={cn(actionRowClass, "text-[#bd3838]")}
            onClick={() => {
              const target = actionSlip;
              setActionSlip(null);
              if (target) setDeleteSlip(target);
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
            <span>Delete slip</span>
          </button>
        </div>
      </BottomSheet>

      <PayplanSlipSheet
        mode={sheetMode}
        categories={categories}
        onClose={() => setSheetMode(null)}
      />

      <ConfirmDialog
        open={deleteSlip !== null}
        title="Delete PayPlan?"
        message="Deleting this slip removes all category allocations inside it. Your recorded transactions remain intact."
        confirmLabel="Delete slip"
        pending={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteSlip(null)}
      />
    </div>
  );
}
