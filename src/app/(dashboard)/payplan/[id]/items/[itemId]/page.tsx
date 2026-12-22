import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { TransactionCard } from "@/components/transactions/transaction-card";
import { pageStackClass } from "@/components/ui/styles";
import { formatIdr } from "@/lib/money/format-idr";
import { requireSessionUser } from "@/lib/auth/require-session";
import { cn } from "@/lib/utils";
import {
  getOwnedPayplanItemTransactions,
  payplanIdSchema,
  payplanItemIdSchema,
} from "@/modules/payplan";
import {
  formatBps,
  formatCompactRange,
  formatSignedIdr,
} from "@/modules/payplan/components/payplan-format";
import { PayplanProgressBar } from "@/modules/payplan/components/payplan-progress-bar";

export const dynamic = "force-dynamic";

export default async function PayplanItemTransactionsPage({
  params,
}: {
  params: Promise<{ id: string; itemId: string }>;
}) {
  const user = await requireSessionUser();
  const { id, itemId } = await params;
  const parsedPlanId = payplanIdSchema.safeParse(id);
  const parsedItemId = payplanItemIdSchema.safeParse(itemId);
  if (!parsedPlanId.success || !parsedItemId.success) notFound();

  const data = await getOwnedPayplanItemTransactions(
    user.id,
    parsedPlanId.data,
    parsedItemId.data,
  );
  if (!data) notFound();

  const remainingBig = BigInt(data.item.remainingAmount);
  const remainingPct = BigInt(data.item.remainingPercentageBps);
  const progress =
    Number(remainingPct > 10_000n ? 10_000n : remainingPct) / 100;

  return (
    <div className={pageStackClass}>
      <div className="min-w-0">
        <h2 className="m-0 truncate text-[1.12rem] font-semibold tracking-[-.02em] text-foreground">
          {data.item.name}
        </h2>
        <p className="m-0 mt-[.15rem] text-[.75rem] text-muted">
          {data.slip.title}
        </p>
      </div>

      <section
        aria-label="Category spending overview"
        className="grid gap-[.85rem] rounded-[1.3rem] border border-border bg-surface p-[1.05rem]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[.75rem] font-medium text-muted">Spent</span>
          <span className="shrink-0 text-[.74rem] font-medium text-muted tabular-nums">
            {formatCompactRange(data.slip.paydayDate, data.slip.effectiveEndDate)}
          </span>
        </div>

        <strong className="min-w-0 text-center text-[1.28rem] font-semibold tracking-[-.03em] text-amount tabular-nums [overflow-wrap:anywhere]">
          {formatIdr(data.item.spentAmount)}
        </strong>

        <PayplanProgressBar
          progress={progress}
          ariaLabel={`${data.item.name} remaining budget`}
          ariaValueText={`${formatBps(remainingPct)} left`}
        />
      </section>

      <section
        aria-label="Category summary"
        className="grid grid-cols-3 gap-[.35rem]"
      >
        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">Budget</p>
          <strong className="text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] text-foreground tabular-nums [overflow-wrap:anywhere]">
            {formatIdr(data.item.allocatedAmount)}
          </strong>
        </article>

        <article className="grid min-h-[4.25rem] min-w-0 content-center justify-items-center gap-1 rounded-[1.15rem] border border-border bg-surface px-1.5 py-2.5 text-center">
          <p className="m-0 text-[.69rem] font-medium text-muted">Spent</p>
          <strong className="text-[clamp(.7rem,2.7vw,.85rem)] font-semibold leading-[1.2] tracking-[-.02em] text-amount tabular-nums [overflow-wrap:anywhere]">
            {formatIdr(data.item.spentAmount)}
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
            {formatSignedIdr(data.item.remainingAmount)}
          </strong>
        </article>
      </section>

      {data.transactions.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          description={`No expenses recorded for ${data.item.name} in this payday period.`}
        />
      ) : (
        <div className="grid gap-[.75rem]">
          {data.transactions.map((tx) => (
            <Link
              key={tx.id}
              href={`/transactions/${tx.id}/edit`}
              className="block rounded-[1.25rem] focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <TransactionCard
                compact
                transaction={{
                  id: tx.id,
                  type: "expense",
                  amount: tx.amountIdr,
                  transactionAt: tx.transactionAt,
                  note: tx.note
                    ? `${tx.accountName} · ${tx.note}`
                    : tx.accountName,
                  categoryName: data.item.name,
                  categoryId: data.item.categoryId,
                  categoryIcon: data.item.icon,
                }}
              />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
