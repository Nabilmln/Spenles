import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/db/types";
import {
  addOwnedPayplanItem,
  createOwnedPayplan,
  deleteOwnedPayplan,
  deleteOwnedPayplanItem,
  reorderOwnedPayplanItems,
  updateOwnedPayplanItem,
} from "./payplan-mutations";

const slipInput = {
  title: "December Pay",
  salaryAmount: 5_000_000n,
  paydayDate: "2026-12-20",
  nextPaydayDate: "2027-01-20",
};

describe("payplan mutations", () => {
  it("creates empty payplan slips and rejects unavailable categories", async () => {
    const emptyDb = {
      execute: vi.fn().mockResolvedValueOnce({ rows: [{ id: "plan-1" }] }),
    } as unknown as Database;

    await expect(
      createOwnedPayplan(emptyDb, "user-1", slipInput, []),
    ).resolves.toEqual({ ok: true, id: "plan-1" });

    const missingCatDb = {
      execute: vi.fn().mockResolvedValueOnce({ rows: [] }),
    } as unknown as Database;

    await expect(
      createOwnedPayplan(missingCatDb, "user-1", slipInput, [
        {
          kind: "expense",
          categoryId: "00000000-0000-4000-8000-000000000099",
          label: null,
          icon: null,
          allocatedAmount: 100_000n,
        },
      ]),
    ).resolves.toEqual({ ok: false, reason: "category-unavailable" });
  });

  it("maps PostgreSQL unique violations (23505) to duplicate reason", async () => {
    const pgDuplicate = Object.assign(new Error("duplicate"), { code: "23505" });
    const db = {
      execute: vi.fn().mockRejectedValue(pgDuplicate),
    } as unknown as Database;

    await expect(
      addOwnedPayplanItem(db, "user-1", "plan-1", {
        kind: "expense",
        categoryId: "cat-1",
        label: null,
        icon: null,
        allocatedAmount: 50_000n,
      }),
    ).resolves.toEqual({ ok: false, reason: "duplicate" });

    await expect(
      updateOwnedPayplanItem(db, "user-1", "plan-1", "item-1", {
        kind: "expense",
        categoryId: "cat-1",
        label: null,
        icon: null,
        allocatedAmount: 50_000n,
      }),
    ).resolves.toEqual({ ok: false, reason: "duplicate" });
  });

  it("verifies ownership row counts on delete and reorder operations", async () => {
    const db = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: "item-1" }] })
        .mockResolvedValueOnce({ rows: [{ id: "item-1" }] })
        .mockResolvedValueOnce({ rows: [{ id: "item-2" }, { id: "item-1" }] }),
    } as unknown as Database;

    await expect(deleteOwnedPayplan(db, "user-1", "plan-x")).resolves.toBeNull();
    await expect(
      deleteOwnedPayplanItem(db, "user-1", "plan-1", "item-1"),
    ).resolves.toEqual({ id: "item-1" });

    await expect(
      reorderOwnedPayplanItems(db, "user-1", "plan-1", ["item-1", "item-2"]),
    ).resolves.toBe(false);
    await expect(
      reorderOwnedPayplanItems(db, "user-1", "plan-1", ["item-2", "item-1"]),
    ).resolves.toBe(true);
  });
});
