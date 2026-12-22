"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, CalendarDays } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SingleDateCalendar } from "@/components/ui/single-date-calendar";
import { useToastActionState } from "@/components/ui/toast";
import {
  fieldClass,
  fieldHintClass,
  fieldLabelClass,
  inputClass,
} from "@/components/ui/styles";
import { addCalendarDays, todayJakartaDate } from "@/lib/dates/calendar";
import { formatDateLong, formatRangeLong } from "@/lib/dates/format-id";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import type { BudgetCategoryOption } from "@/modules/budgets/components/budget-picker-sheets";
import { AmountCalculatorSheet } from "@/modules/transactions/components/amount-calculator-sheet";
import {
  createPayplanAction,
  updatePayplanSlipAction,
  type PayplanActionState,
} from "../actions/payplan-actions";
import type { PayplanSlipRow } from "../queries/payplans";
import { resolvePayplanEffectiveEndDate } from "../services/payplan-metrics";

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

function PayplanSlipSheetForm({
  mode,
  onClose,
}: {
  mode: PayplanSlipSheetMode;
  onClose: () => void;
}) {
  const router = useRouter();
  const isEdit = mode.kind === "edit";
  const action = isEdit ? updatePayplanSlipAction : createPayplanAction;
  const handleRedirect = useCallback(
    (path: string) => {
      onClose();
      router.push(path);
    },
    [onClose, router],
  );
  const handleSuccess = useCallback(() => {
    if (isEdit) {
      router.refresh();
      onClose();
    }
  }, [isEdit, onClose, router]);

  const [, formAction, pending] = useToastActionState<
    PayplanActionState,
    FormData
  >(action, {}, handleRedirect, handleSuccess);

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
  const [calculatorOpen, setCalculatorOpen] = useState(false);

  const effectiveEnd =
    paydayDate && nextPaydayDate && nextPaydayDate > paydayDate
      ? resolvePayplanEffectiveEndDate(nextPaydayDate)
      : null;

  const duplicatedItemsJson =
    mode.kind === "duplicate"
      ? JSON.stringify(
          mode.source.items.map((item) => ({
            kind: item.kind,
            categoryId: item.kind === "expense" ? item.categoryId : null,
            label: item.kind === "saving" ? item.name : null,
            icon: item.kind === "saving" ? item.icon : null,
            allocatedAmount: item.allocatedAmount,
          })),
        )
      : "";

  return (
    <>
      <form
        id="payplan-slip-sheet-form"
        action={formAction}
        className="grid gap-[1rem]"
      >
        {mode.kind === "edit" ? (
          <input type="hidden" name="id" value={mode.slip.id} />
        ) : null}
        {mode.kind === "duplicate" ? (
          <input type="hidden" name="itemsJson" value={duplicatedItemsJson} />
        ) : null}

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
          <button
            type="button"
            className={sheetFieldButtonClass()}
            onClick={() => setCalculatorOpen(true)}
            aria-haspopup="dialog"
          >
            <span
              className={cn(
                "min-w-0 truncate tabular-nums",
                !salaryAmount && "text-muted",
              )}
            >
              {salaryAmount ? formatIdr(salaryAmount) : "Enter salary amount"}
            </span>
            <Calculator
              size={17}
              aria-hidden="true"
              className="shrink-0 text-muted"
            />
          </button>
          <input type="hidden" name="salaryAmount" value={salaryAmount} />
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

        {mode.kind === "create" ? (
          <p className="m-0 rounded-[1.12rem] bg-surface-subtle px-3 py-2.5 text-[.76rem] text-muted">
            After saving this slip, you will continue to add category budgets on
            the next screen.
          </p>
        ) : mode.kind === "duplicate" ? (
          <p className="m-0 rounded-[1.12rem] bg-surface-subtle px-3 py-2.5 text-[.76rem] text-muted">
            Copies {mode.source.items.length} category allocation
            {mode.source.items.length === 1 ? "" : "s"} into the new slip so you
            can adjust amounts on the next screen.
          </p>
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
                ? "Duplicate & continue"
                : "Continue to categories"}
        </Button>
      </form>

      <AmountCalculatorSheet
        open={calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        initialAmount={salaryAmount}
        onCommit={setSalaryAmount}
      />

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
    </>
  );
}

export function PayplanSlipSheet({
  mode,
  onClose,
}: {
  mode: PayplanSlipSheetMode | null;
  categories?: BudgetCategoryOption[];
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
        <PayplanSlipSheetForm key={formKey} mode={mode} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}
