import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/require-session";
import { TransactionCard } from "@/components/transactions/transaction-card";
import { emptyStateClass, pageStackClass } from "@/components/ui/styles";
import { formatRangeLong } from "@/lib/dates/format-id";
import { formatIdr } from "@/lib/money/format-idr";
import { cn } from "@/lib/utils";
import {
  getOwnedPayplanItemTransactions,
  payplanIdSchema,
  payplanItemIdSchema,
} from "@/modules/payplan";
import { formatSignedIdr } from "@/modules/payplan/components/payplan-format";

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

  return (
    <div className={pageStackClass}>
      <section className="grid gap-[.7rem] rounded-[1.3rem] border border-border bg-surface p-[1.05rem]">
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[1.08rem] font-semibold tracking-[-.02em] text-foreground">
            {data.item.name}
          </h2>
          <p className="m-0 mt-[.15rem] text-[.74rem] text-muted">
            {data.slip.title} ·{" "}
            {formatRangeLong(data.slip.paydayDate, data.slip.effectiveEndDate)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-border pt-[.75rem] tabular-nums">
          <div className="grid min-w-0 gap-0.5">
            <span className="text-[.68rem] text-muted">Budget</span>
            <strong className="truncate text-[.85rem] font-semibold text-foreground">
              {formatIdr(data.item.allocatedAmount)}
            </strong>
          </div>
          <div className="grid min-w-0 gap-0.5 text-center">
            <span className="text-[.68rem] text-muted">Spent</span>
            <strong className="truncate text-[.85rem] font-semibold text-amount">
              {formatIdr(data.item.spentAmount)}
            </strong>
          </div>
          <div className="grid min-w-0 gap-0.5 text-right">
            <span className="text-[.68rem] text-muted">Left</span>
            <strong
              className={cn(
                "truncate text-[.85rem] font-semibold",
                remainingBig < 0n ? "text-[#bd3838]" : "text-foreground",
              )}
            >
              {formatSignedIdr(data.item.remainingAmount)}
            </strong>
          </div>
        </div>
      </section>

      {data.transactions.length === 0 ? (
        <div className={emptyStateClass}>
          <p className="m-0 text-muted">
            No expenses recorded for {data.item.name} within this payday cycle
            yet.
          </p>
        </div>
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
