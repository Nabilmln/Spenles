import { requireSessionUser } from "@/lib/auth/require-session";
import { pageStackClass } from "@/components/ui/styles";
import { listActiveExpenseCategoryOptions } from "@/modules/budgets";
import { listOwnedPayplans, PayplanList } from "@/modules/payplan";

export const dynamic = "force-dynamic";

export default async function PayplanPage() {
  const user = await requireSessionUser();
  const [data, categories] = await Promise.all([
    listOwnedPayplans(user.id),
    listActiveExpenseCategoryOptions(user.id),
  ]);

  return (
    <div className={pageStackClass}>
      <PayplanList data={data} categories={categories} />
    </div>
  );
}
