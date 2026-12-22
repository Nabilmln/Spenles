"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatSignedIdr } from "./payplan-format";

const PRIVACY_MASK = "••••••";

export function PayplanSummaryCard({
  totalIncome,
  totalRemaining,
}: {
  totalIncome: string;
  totalRemaining: string;
}) {
  const [hidden, setHidden] = useState(false);
  const remainingBig = BigInt(totalRemaining);
  const isNegative = remainingBig < 0n;

  return (
    <section
      aria-label="PayPlan summary"
      className="grid gap-[.85rem] rounded-[1.15rem] border border-border bg-surface p-[1.05rem]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-[.82rem] font-medium text-muted">
          All PayPlan Slips
        </p>
        <button
          type="button"
          className="grid size-[2.2rem] shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-surface-subtle text-muted transition-colors hover:bg-primary-50 hover:text-primary-600 focus-visible:outline-2 focus-visible:outline-primary-600"
          aria-label={hidden ? "Show amounts" : "Hide amounts"}
          aria-pressed={hidden}
          onClick={() => setHidden((current) => !current)}
        >
          {hidden ? (
            <EyeOff size={16} aria-hidden="true" />
          ) : (
            <Eye size={16} aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-border pt-[.85rem]">
        <div className="grid min-w-0 gap-1">
          <span className="text-[.74rem] font-medium text-muted">
            Total Income
          </span>
          <strong className="min-w-0 text-[1rem] font-semibold tracking-[-.02em] text-foreground tabular-nums [overflow-wrap:anywhere]">
            {hidden ? PRIVACY_MASK : formatSignedIdr(totalIncome)}
          </strong>
        </div>

        <div className="grid min-w-0 gap-1 text-right">
          <span className="text-[.74rem] font-medium text-muted">
            Total Remaining
          </span>
          <strong
            className={cn(
              "min-w-0 text-[1rem] font-semibold tracking-[-.02em] tabular-nums [overflow-wrap:anywhere]",
              !hidden && isNegative ? "text-[#bd3838]" : "text-foreground",
            )}
          >
            {hidden ? PRIVACY_MASK : formatSignedIdr(totalRemaining)}
          </strong>
        </div>
      </div>
    </section>
  );
}
