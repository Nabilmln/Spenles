import { notFound } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/require-session";
import { pageStackClass } from "@/components/ui/styles";
import { listActiveExpenseCategoryOptions } from "@/modules/budgets";
import {
  getOwnedPayplanDetail,
  PayplanDetail,
  payplanIdSchema,
} from "@/modules/payplan";

export const dynamic = "force-dynamic";

export default async function PayplanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireSessionUser();
  const { id } = await params;
  const parsedId = payplanIdSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const [slip, categories] = await Promise.all([
    getOwnedPayplanDetail(user.id, parsedId.data),
    listActiveExpenseCategoryOptions(user.id),
  ]);

  if (!slip) notFound();

  return (
    <div className={pageStackClass}>
      <PayplanDetail slip={slip} categories={categories} />
    </div>
  );
}
