import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/db/types";

vi.mock("@/db", () => ({ db: {} }));

import {
  getOwnedPayplanDetail,
  getOwnedPayplanItemTransactions,
  listOwnedPayplans,
} from "./payplans";

describe("payplan queries", () => {
  it("hydrates multiple slips, H-1 end dates, overspend totals, and saving cuts", async () => {
    const database = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: "plan-1",
              title: "December Pay",
              salary_amount: "1000000",
              payday_date: "2026-12-20",
              next_payday_date: "2027-01-20",
              created_at: new Date("2026-12-20T00:00:00Z"),
              updated_at: new Date("2026-12-20T00:00:00Z"),
            },
            {
              id: "plan-2",
              title: "Bonus",
              salary_amount: "500000",
              payday_date: "2026-12-01",
              next_payday_date: "2026-12-15",
              created_at: new Date("2026-12-01T00:00:00Z"),
              updated_at: new Date("2026-12-01T00:00:00Z"),
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: "item-1",
              payplan_id: "plan-1",
              kind: "expense",
              category_id: "cat-food",
              category_name: "Food & Drinks",
              category_icon: "utensils",
              label: null,
              icon: null,
              allocated_amount: "600000",
              sort_order: 0,
              spent_amount: "800000",
            },
            {
              id: "item-2",
              payplan_id: "plan-1",
              kind: "saving",
              category_id: null,
              category_name: null,
              category_icon: null,
              label: "Emergency",
              icon: "piggy-bank",
              allocated_amount: "300000",
              sort_order: 1,
              spent_amount: "0",
            },
            {
              id: "item-3",
              payplan_id: "plan-2",
              kind: "expense",
              category_id: "cat-bill",
              category_name: "Bills",
              category_icon: "receipt",
              label: null,
              icon: null,
              allocated_amount: "500000",
              sort_order: 0,
              spent_amount: "700000",
            },
          ],
        }),
    } as unknown as Database;

    const result = await listOwnedPayplans("user-1", database);

    expect(result.totals).toEqual({
      totalIncome: "1500000",
      totalRemaining: "0",
    });
    expect(result.slips).toHaveLength(2);
    expect(result.slips[0].effectiveEndDate).toBe("2027-01-19");
    expect(result.slips[0].remainingSalary).toBe("200000");
    expect(result.slips[0].items[1]).toMatchObject({
      name: "Emergency",
      preservedAmount: "200000",
      cutAmount: "100000",
      status: "warning",
    });
    expect(result.slips[1].effectiveEndDate).toBe("2026-12-14");
    expect(result.slips[1].remainingSalary).toBe("-200000");
    expect(result.slips[1].status).toBe("exceeded");
  });

  it("returns null from getOwnedPayplanDetail when the slip is not owned", async () => {
    const database = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as Database;

    await expect(
      getOwnedPayplanDetail("user-1", "00000000-0000-4000-8000-000000000001", database),
    ).resolves.toBeNull();
  });

  it("rejects saving items when loading item transactions and maps expense transactions", async () => {
    const slipRow = {
      id: "plan-1",
      title: "Salary",
      salary_amount: "1000000",
      payday_date: "2026-12-20",
      next_payday_date: "2027-01-20",
      created_at: new Date("2026-12-20T00:00:00Z"),
      updated_at: new Date("2026-12-20T00:00:00Z"),
    };
    const savingItem = {
      id: "item-save",
      payplan_id: "plan-1",
      kind: "saving",
      category_id: null,
      category_name: null,
      category_icon: null,
      label: "Savings",
      icon: "wallet",
      allocated_amount: "200000",
      sort_order: 0,
      spent_amount: "0",
    };
    const expenseItem = {
      id: "item-exp",
      payplan_id: "plan-1",
      kind: "expense",
      category_id: "00000000-0000-4000-8000-000000000010",
      category_name: "Food",
      category_icon: "utensils",
      label: null,
      icon: null,
      allocated_amount: "300000",
      sort_order: 1,
      spent_amount: "50000",
    };

    const dbForSaving = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({ rows: [slipRow] })
        .mockResolvedValueOnce({ rows: [savingItem] }),
    } as unknown as Database;

    await expect(
      getOwnedPayplanItemTransactions("user-1", "plan-1", "item-save", dbForSaving),
    ).resolves.toBeNull();

    const dbForExpense = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({ rows: [slipRow] })
        .mockResolvedValueOnce({ rows: [savingItem, expenseItem] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: "tx-1",
              amount: "50000",
              transaction_at: "2026-12-21T03:00:00.000Z",
              note: "Lunch",
              account_name: "Cash",
            },
          ],
        }),
    } as unknown as Database;

    const detail = await getOwnedPayplanItemTransactions(
      "user-1",
      "plan-1",
      "item-exp",
      dbForExpense,
    );

    expect(detail?.slip.effectiveEndDate).toBe("2027-01-19");
    expect(detail?.transactions).toEqual([
      {
        id: "tx-1",
        amountIdr: "50000",
        transactionAt: new Date("2026-12-21T03:00:00.000Z"),
        note: "Lunch",
        accountName: "Cash",
      },
    ]);
  });
});
