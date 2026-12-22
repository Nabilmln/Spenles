"use client";

import { createElement, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, ChevronRight } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { useToastActionState } from "@/components/ui/toast";
import {
  fieldClass,
  fieldHintClass,
  fieldLabelClass,
  inputClass,
  segmentedOptionClass,
} from "@/components/ui/styles";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import {
  BudgetCategorySheet,
  type BudgetCategoryOption,
} from "@/modules/budgets/components/budget-picker-sheets";
import { resolveCategoryIcon } from "@/modules/categories/constants/category-icons";
import { AmountCalculatorSheet } from "@/modules/transactions/components/amount-calculator-sheet";
import {
  addPayplanItemAction,
  updatePayplanItemAction,
  type PayplanActionState,
} from "../actions/payplan-actions";
import type { PayplanItemRow } from "../queries/payplans";
import { formatSignedIdr } from "./payplan-format";
import { PayplanIconSheet } from "./payplan-picker-sheets";

function sheetFieldButtonClass() {
  return cn(
    inputClass,
    "flex min-h-[2.9rem] cursor-pointer items-center justify-between gap-[.5rem] bg-white! p-[.72rem_.85rem] text-left",
  );
}

function PayplanItemForm({
  payplanId,
  initial,
  categories,
  availableBudget,
  onClose,
}: {
  payplanId: string;
  initial: PayplanItemRow | null;
  categories: BudgetCategoryOption[];
  availableBudget: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const action = initial ? updatePayplanItemAction : addPayplanItemAction;
  const [, formAction, pending] = useToastActionState<
    PayplanActionState,
    FormData
  >(action, {}, undefined, () => {
    router.refresh();
    onClose();
  });

  const [kind, setKind] = useState<"expense" | "saving">(
    initial?.kind ?? "expense",
  );
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [label, setLabel] = useState(
    initial?.kind === "saving" ? initial.name : "",
  );
  const [icon, setIcon] = useState(initial?.icon ?? "wallet");
  const [allocatedAmount, setAllocatedAmount] = useState(
    initial?.allocatedAmount ?? "",
  );
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [iconSheetOpen, setIconSheetOpen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);

  const selectedCategory = categories.find((cat) => cat.id === categoryId);
  const savingIconNode = createElement(
    resolveCategoryIcon(
      initial?.id ?? "saving",
      label || "Saving",
      icon,
    ),
    { size: 19, "aria-hidden": true },
  );

  const availableBig = BigInt(availableBudget);
  const enteredBig = /^\d+$/u.test(allocatedAmount)
    ? BigInt(allocatedAmount)
    : 0n;
  const remainingAfterAllocation = availableBig - enteredBig;

  return (
    <>
      <form
        id="payplan-item-sheet-form"
        action={formAction}
        className="grid gap-[1.05rem]"
      >
        <input type="hidden" name="payplanId" value={payplanId} />
        {initial ? (
          <input type="hidden" name="itemId" value={initial.id} />
        ) : null}

        <div className={fieldClass}>
          <span className={fieldLabelClass}>Allocation type</span>
          <div className="flex gap-[.4rem]" role="group" aria-label="Item type">
            {(["expense", "saving"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={kind === option}
                className={segmentedOptionClass(kind === option)}
                onClick={() => setKind(option)}
              >
                {option === "expense" ? "Expense category" : "Saving note"}
              </button>
            ))}
          </div>
          <input type="hidden" name="kind" value={kind} />
          <p className={fieldHintClass}>
            {kind === "expense"
              ? "Tracks recorded expense transactions for this category within the slip dates."
              : "Tracks a planned saving goal. Over-budget expenses reduce available savings."}
          </p>
        </div>

        {kind === "expense" ? (
          <div className={fieldClass}>
            <span className={fieldLabelClass}>Expense category</span>
            <button
              type="button"
              className={sheetFieldButtonClass()}
              onClick={() => setCategorySheetOpen(true)}
              aria-haspopup="dialog"
            >
              <span className="min-w-0 truncate">
                {selectedCategory?.name ?? "Choose Category"}
              </span>
              <ChevronRight
                size={18}
                aria-hidden="true"
                className="shrink-0 text-muted"
              />
            </button>
            <input type="hidden" name="categoryId" value={categoryId} />
            <input type="hidden" name="label" value="" />
            <input type="hidden" name="icon" value="" />
          </div>
        ) : (
          <div className={fieldClass}>
            <span className={fieldLabelClass}>Saving category name</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Choose saving icon"
                aria-haspopup="dialog"
                className="grid size-[2.9rem] shrink-0 cursor-pointer place-items-center rounded-[1.12rem] border border-border bg-white text-foreground"
                onClick={() => setIconSheetOpen(true)}
              >
                {savingIconNode}
              </button>
              <input
                className={inputClass}
                name="label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="e.g. Emergency Fund"
                maxLength={80}
                required
              />
            </div>
            <input type="hidden" name="categoryId" value="" />
            <input type="hidden" name="icon" value={icon} />
          </div>
        )}

        <div className={fieldClass}>
          <span className={fieldLabelClass}>Allocated amount (IDR)</span>
          <button
            type="button"
            className={sheetFieldButtonClass()}
            onClick={() => setCalculatorOpen(true)}
            aria-haspopup="dialog"
          >
            <span
              className={cn(
                "min-w-0 truncate tabular-nums",
                !allocatedAmount && "text-muted",
              )}
            >
              {allocatedAmount ? formatIdr(allocatedAmount) : "Enter amount"}
            </span>
            <Calculator
              size={17}
              aria-hidden="true"
              className="shrink-0 text-muted"
            />
          </button>
          <input
            type="hidden"
            name="allocatedAmount"
            value={allocatedAmount}
          />
          <p
            className={cn(
              fieldHintClass,
              "tabular-nums",
              remainingAfterAllocation < 0n && "text-[#bd3838]",
            )}
          >
            Remaining budget to allocate:{" "}
            {formatSignedIdr(remainingAfterAllocation)}
          </p>
        </div>

        <Button
          type="submit"
          disabled={pending}
          className="w-full justify-center"
        >
          {pending
            ? "Saving..."
            : initial
              ? "Save changes"
              : "Add to PayPlan"}
        </Button>
      </form>

      <AmountCalculatorSheet
        open={calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        initialAmount={allocatedAmount}
        availableBudget={availableBudget}
        remainingLabel="Remaining budget"
        onCommit={setAllocatedAmount}
      />

      <BudgetCategorySheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        categories={categories}
        selectedId={categoryId}
        onSelect={setCategoryId}
      />

      <PayplanIconSheet
        open={iconSheetOpen}
        onClose={() => setIconSheetOpen(false)}
        selectedIcon={icon}
        onSelect={setIcon}
      />
    </>
  );
}

export function PayplanItemSheet({
  open,
  payplanId,
  initial,
  categories,
  availableBudget,
  onClose,
}: {
  open: boolean;
  payplanId: string;
  initial: PayplanItemRow | null;
  categories: BudgetCategoryOption[];
  availableBudget: string;
  onClose: () => void;
}) {
  const title = initial ? "Edit allocation" : "Add allocation";

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      ariaLabel={title}
    >
      {open ? (
        <PayplanItemForm
          key={initial?.id ?? "new"}
          payplanId={payplanId}
          initial={initial}
          categories={categories}
          availableBudget={availableBudget}
          onClose={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}
