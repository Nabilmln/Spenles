"use client";

import { createElement, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, Plus, Trash2 } from "lucide-react";
import { AmountInput } from "@/components/ui/amount-input";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SingleDateCalendar } from "@/components/ui/single-date-calendar";
import { useToastActionState } from "@/components/ui/toast";
import {
  fieldClass,
  fieldHintClass,
  fieldLabelClass,
  inputClass,
  segmentedOptionClass,
} from "@/components/ui/styles";
import { addCalendarDays, todayJakartaDate } from "@/lib/dates/calendar";
import { formatDateLong, formatRangeLong } from "@/lib/dates/format-id";
import { cn } from "@/lib/utils";
import {
  BudgetCategorySheet,
  type BudgetCategoryOption,
} from "@/modules/budgets/components/budget-picker-sheets";
import { resolveCategoryIcon } from "@/modules/categories/constants/category-icons";
import {
  createPayplanAction,
  updatePayplanSlipAction,
  type PayplanActionState,
} from "../actions/payplan-actions";
import type { PayplanSlipRow } from "../queries/payplans";
import { resolvePayplanEffectiveEndDate } from "../services/payplan-metrics";
import { formatSignedIdr } from "./payplan-format";
import { PayplanIconSheet } from "./payplan-picker-sheets";

type DraftItem = {
  localId: string;
  kind: "expense" | "saving";
  categoryId: string;
  label: string;
  icon: string | null;
  allocatedAmount: string;
};

export type PayplanSlipSheetMode =
  | { kind: "create" }
  | { kind: "duplicate"; source: PayplanSlipRow }
  | { kind: "edit"; slip: PayplanSlipRow };

function sheetFieldButtonClass() {
  return cn(
    inputClass,
    "flex min-h-[2.9rem] cursor-pointer items-center justify-between gap-[.5rem] bg-white! p-[.72rem_.85rem] text-left",
  );
}

function defaultDates() {
  const payday = todayJakartaDate();
  const next = addCalendarDays(payday, 30) ?? payday;
  return { payday, next };
}

function buildInitialDrafts(mode: PayplanSlipSheetMode): DraftItem[] {
  if (mode.kind !== "duplicate") return [];
  return mode.source.items.map((item, idx) => ({
    localId: `dup-${idx}-${item.id}`,
    kind: item.kind,
    categoryId: item.categoryId ?? "",
    label: item.kind === "saving" ? item.name : "",
    icon: item.kind === "saving" ? item.icon : null,
    allocatedAmount: item.allocatedAmount,
  }));
}

function PayplanSlipSheetForm({
  mode,
  categories,
  onClose,
}: {
  mode: PayplanSlipSheetMode;
  categories: BudgetCategoryOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const isEdit = mode.kind === "edit";
  const action = isEdit ? updatePayplanSlipAction : createPayplanAction;
  const [, formAction, pending] = useToastActionState<
    PayplanActionState,
    FormData
  >(action, {}, undefined, () => {
    router.refresh();
    onClose();
  });

  const defaults = defaultDates();
  const [title, setTitle] = useState(() => {
    if (mode.kind === "edit") return mode.slip.title;
    if (mode.kind === "duplicate") return `${mode.source.title} (Copy)`;
    return "Payday Plan";
  });
  const [salaryAmount, setSalaryAmount] = useState(() => {
    if (mode.kind === "edit") return mode.slip.salaryAmount;
    if (mode.kind === "duplicate") return mode.source.salaryAmount;
    return "";
  });
  const [paydayDate, setPaydayDate] = useState(() =>
    mode.kind === "edit" ? mode.slip.paydayDate : defaults.payday,
  );
  const [nextPaydayDate, setNextPaydayDate] = useState(() =>
    mode.kind === "edit" ? mode.slip.nextPaydayDate : defaults.next,
  );
  const [datePickerTarget, setDatePickerTarget] = useState<
    "payday" | "next" | null
  >(null);

  const [items, setItems] = useState<DraftItem[]>(() =>
    buildInitialDrafts(mode),
  );
  const [pickingCategoryFor, setPickingCategoryFor] = useState<string | null>(
    null,
  );
  const [pickingIconFor, setPickingIconFor] = useState<string | null>(null);

  const salaryBig = /^\d+$/u.test(salaryAmount) ? BigInt(salaryAmount) : 0n;
  const allocatedBig = items.reduce((sum, item) => {
    return /^\d+$/u.test(item.allocatedAmount)
      ? sum + BigInt(item.allocatedAmount)
      : sum;
  }, 0n);
  const unallocated = salaryBig - allocatedBig;

  const effectiveEnd =
    paydayDate && nextPaydayDate && nextPaydayDate > paydayDate
      ? resolvePayplanEffectiveEndDate(nextPaydayDate)
      : null;

  function addDraftItem(kind: "expense" | "saving") {
    const usedIds = new Set(
      items.filter((i) => i.kind === "expense").map((i) => i.categoryId),
    );
    const firstAvailable =
      categories.find((cat) => !usedIds.has(cat.id))?.id ?? "";
    setItems((current) => [
      ...current,
      {
        localId: `draft-${Date.now()}-${current.length}`,
        kind,
        categoryId: kind === "expense" ? firstAvailable : "",
        label: "",
        icon: kind === "saving" ? "wallet" : null,
        allocatedAmount: "",
      },
    ]);
  }

  function updateDraftItem(localId: string, patch: Partial<DraftItem>) {
    setItems((current) =>
      current.map((item) =>
        item.localId === localId ? { ...item, ...patch } : item,
      ),
    );
  }

  function removeDraftItem(localId: string) {
    setItems((current) => current.filter((item) => item.localId !== localId));
  }

  const serializedItems = JSON.stringify(
    items.map((item) => ({
      kind: item.kind,
      categoryId: item.kind === "expense" ? item.categoryId : null,
      label: item.kind === "saving" ? item.label : null,
      icon: item.kind === "saving" ? item.icon : null,
      allocatedAmount: item.allocatedAmount,
    })),
  );

  const activeCategoryDraft = items.find(
    (item) => item.localId === pickingCategoryFor,
  );
  const activeIconDraft = items.find((item) => item.localId === pickingIconFor);

  return (
    <>
      <form
        id="payplan-slip-sheet-form"
        action={formAction}
        className="grid gap-[1rem]"
      >
        {mode.kind === "edit" ? (
          <input type="hidden" name="id" value={mode.slip.id} />
        ) : (
          <input type="hidden" name="itemsJson" value={serializedItems} />
        )}

        <label className={fieldClass}>
          <span className={fieldLabelClass}>Slip title</span>
          <input
            className={inputClass}
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. December Payday"
            maxLength={80}
            required
          />
        </label>

        <div className={fieldClass}>
          <span className={fieldLabelClass}>Primary salary (IDR)</span>
          <AmountInput
            name="salaryAmount"
            defaultValue={salaryAmount}
            placeholder="10.000.000"
            onChange={setSalaryAmount}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-[.65rem]">
          <div className={fieldClass}>
            <span className={fieldLabelClass}>Payday date</span>
            <button
              type="button"
              className={sheetFieldButtonClass()}
              onClick={() => setDatePickerTarget("payday")}
              aria-haspopup="dialog"
            >
              <span className="min-w-0 truncate text-[.82rem]">
                {paydayDate ? formatDateLong(paydayDate) : "Select date"}
              </span>
              <CalendarDays
                size={16}
                aria-hidden="true"
                className="shrink-0 text-muted"
              />
            </button>
            <input type="hidden" name="paydayDate" value={paydayDate} />
          </div>

          <div className={fieldClass}>
            <span className={fieldLabelClass}>Next payday</span>
            <button
              type="button"
              className={sheetFieldButtonClass()}
              onClick={() => setDatePickerTarget("next")}
              aria-haspopup="dialog"
            >
              <span className="min-w-0 truncate text-[.82rem]">
                {nextPaydayDate
                  ? formatDateLong(nextPaydayDate)
                  : "Select date"}
              </span>
              <CalendarDays
                size={16}
                aria-hidden="true"
                className="shrink-0 text-muted"
              />
            </button>
            <input
              type="hidden"
              name="nextPaydayDate"
              value={nextPaydayDate}
            />
          </div>
        </div>

        <p className={fieldHintClass}>
          {effectiveEnd
            ? `Active expense range: ${formatRangeLong(paydayDate, effectiveEnd)} (ends H-1 before next payday).`
            : "Next payday must be after the payday date."}
        </p>

        {!isEdit ? (
          <div className="grid gap-[.75rem] border-t border-border pt-[.9rem]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-[.86rem] font-medium text-foreground">
                  Salary allocations
                </span>
                <span
                  className={cn(
                    "block text-[.75rem] tabular-nums",
                    unallocated < 0n ? "text-[#bd3838]" : "text-muted",
                  )}
                >
                  Remaining to allocate: {formatSignedIdr(unallocated)}
                </span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className={cn(
                    segmentedOptionClass(false),
                    "inline-flex items-center gap-1 px-2.5! py-1.5! text-[.74rem]!",
                  )}
                  onClick={() => addDraftItem("expense")}
                >
                  <Plus size={14} aria-hidden="true" />
                  Expense
                </button>
                <button
                  type="button"
                  className={cn(
                    segmentedOptionClass(false),
                    "inline-flex items-center gap-1 px-2.5! py-1.5! text-[.74rem]!",
                  )}
                  onClick={() => addDraftItem("saving")}
                >
                  <Plus size={14} aria-hidden="true" />
                  Saving
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="m-0 rounded-[1.12rem] border border-dashed border-border px-3 py-4 text-center text-[.78rem] text-muted">
                Add expense categories or saving notes to split this paycheck,
                or save now and add categories inside the slip.
              </p>
            ) : (
              <div className="grid gap-[.65rem]">
                {items.map((item) => {
                  const selectedCat = categories.find(
                    (cat) => cat.id === item.categoryId,
                  );
                  const savingIconNode = createElement(
                    resolveCategoryIcon(
                      item.localId,
                      item.label || "Saving",
                      item.icon,
                    ),
                    { size: 18, "aria-hidden": true },
                  );
                  return (
                    <div
                      key={item.localId}
                      className="grid gap-[.55rem] rounded-[1.12rem] border border-border bg-surface-subtle p-[.75rem]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-surface px-2.5 py-[.18rem] text-[.7rem] font-medium text-foreground">
                          {item.kind === "expense" ? "Expense" : "Saving"}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove allocation row"
                          className="grid size-7 cursor-pointer place-items-center rounded-full border-0 bg-surface text-muted hover:text-[#bd3838]"
                          onClick={() => removeDraftItem(item.localId)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>

                      {item.kind === "expense" ? (
                        <button
                          type="button"
                          className={sheetFieldButtonClass()}
                          onClick={() => setPickingCategoryFor(item.localId)}
                          aria-haspopup="dialog"
                        >
                          <span className="min-w-0 truncate">
                            {selectedCat?.name ?? "Choose Expense Category"}
                          </span>
                          <ChevronRight
                            size={16}
                            aria-hidden="true"
                            className="shrink-0 text-muted"
                          />
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="Choose saving icon"
                            aria-haspopup="dialog"
                            className="grid size-[2.9rem] shrink-0 cursor-pointer place-items-center rounded-[1.12rem] border border-border bg-surface text-foreground"
                            onClick={() => setPickingIconFor(item.localId)}
                          >
                            {savingIconNode}
                          </button>
                          <input
                            className={cn(inputClass, "bg-white!")}
                            placeholder="Saving purpose (e.g. Emergency Fund)"
                            value={item.label}
                            maxLength={80}
                            onChange={(event) =>
                              updateDraftItem(item.localId, {
                                label: event.target.value,
                              })
                            }
                          />
                        </div>
                      )}

                      <AmountInput
                        name={`draft-amount-${item.localId}`}
                        defaultValue={item.allocatedAmount}
                        placeholder="Allocation amount"
                        onChange={(digits: string) =>
                          updateDraftItem(item.localId, {
                            allocatedAmount: digits,
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
        <Button
          type="submit"
          disabled={pending}
          className="w-full justify-center"
        >
          {pending
            ? "Saving..."
            : mode.kind === "edit"
              ? "Save changes"
              : mode.kind === "duplicate"
                ? "Save duplicate"
                : "Save PayPlan"}
        </Button>
      </form>

      <BottomSheet
        open={datePickerTarget !== null}
        onClose={() => setDatePickerTarget(null)}
        title={
          datePickerTarget === "payday" ? "Payday date" : "Next payday date"
        }
        ariaLabel="Choose date"
        zIndex="z-[85]"
      >
        <SingleDateCalendar
          value={datePickerTarget === "payday" ? paydayDate : nextPaydayDate}
          onChange={(selected) => {
            if (datePickerTarget === "payday") {
              setPaydayDate(selected);
              if (nextPaydayDate <= selected) {
                setNextPaydayDate(addCalendarDays(selected, 30) ?? selected);
              }
            } else {
              setNextPaydayDate(selected);
            }
            setDatePickerTarget(null);
          }}
        />
      </BottomSheet>

      <BudgetCategorySheet
        open={pickingCategoryFor !== null}
        onClose={() => setPickingCategoryFor(null)}
        categories={categories}
        selectedId={activeCategoryDraft?.categoryId ?? ""}
        onSelect={(categoryId) => {
          if (pickingCategoryFor) {
            updateDraftItem(pickingCategoryFor, { categoryId });
          }
        }}
      />

      <PayplanIconSheet
        open={pickingIconFor !== null}
        onClose={() => setPickingIconFor(null)}
        selectedIcon={activeIconDraft?.icon ?? "wallet"}
        onSelect={(icon) => {
          if (pickingIconFor) {
            updateDraftItem(pickingIconFor, { icon });
          }
        }}
      />
    </>
  );
}

export function PayplanSlipSheet({
  mode,
  categories,
  onClose,
}: {
  mode: PayplanSlipSheetMode | null;
  categories: BudgetCategoryOption[];
  onClose: () => void;
}) {
  const title =
    mode?.kind === "edit"
      ? "Edit PayPlan"
      : mode?.kind === "duplicate"
        ? "Duplicate PayPlan"
        : "Create PayPlan";

  const formKey =
    mode === null
      ? "closed"
      : mode.kind === "create"
        ? "create"
        : mode.kind === "duplicate"
          ? `dup-${mode.source.id}`
          : `edit-${mode.slip.id}`;

  return (
    <BottomSheet
      open={mode !== null}
      onClose={onClose}
      title={title}
      ariaLabel={title}
    >
      {mode ? (
        <PayplanSlipSheetForm
          key={formKey}
          mode={mode}
          categories={categories}
          onClose={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}
