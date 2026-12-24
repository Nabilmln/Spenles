import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CATEGORIES } from "@/db/seed/default-categories";
import type { Database } from "@/db/types";

vi.mock("@/db", () => ({ db: {} }));

import { ensureUserFoundationWithDatabase } from "./ensure-user-foundation";

function createMockDb(countResponses: Array<{
  profile_count: number;
  category_count: number;
  account_count: number;
}>) {
  let executeCalls = 0;
  let batchCalls = 0;

  const insertBuilder = () => ({
    values: () => ({
      onConflictDoNothing: () => ({ kind: "insert" }),
    }),
  });

  const database = {
    execute: vi.fn(async () => {
      const row = countResponses[Math.min(executeCalls, countResponses.length - 1)];
      executeCalls += 1;
      return { rows: [row] };
    }),
    insert: vi.fn(insertBuilder),
    batch: vi.fn(async () => {
      batchCalls += 1;
      return [];
    }),
  } as unknown as Database;

  return {
    database,
    getCounts: () => ({ executeCalls, batchCalls }),
  };
}

describe("ensureUserFoundationWithDatabase", () => {
  it("skips batch writes when profile, default categories, and default account already exist", async () => {
    const { database, getCounts } = createMockDb([
      {
        profile_count: 1,
        category_count: DEFAULT_CATEGORIES.length,
        account_count: 1,
      },
    ]);

    const result = await ensureUserFoundationWithDatabase(database, {
      id: "user-1",
      name: "Alice",
    });

    expect(result).toEqual({
      profileCreated: true,
      categoryCount: DEFAULT_CATEGORIES.length,
      accountCount: 1,
    });
    expect(getCounts()).toEqual({ executeCalls: 1, batchCalls: 0 });
  });

  it("provisions foundation records in a single batch for new users", async () => {
    const { database, getCounts } = createMockDb([
      { profile_count: 0, category_count: 0, account_count: 0 },
      {
        profile_count: 1,
        category_count: DEFAULT_CATEGORIES.length,
        account_count: 1,
      },
    ]);

    const result = await ensureUserFoundationWithDatabase(database, {
      id: "user-2",
      name: "  ",
    });

    expect(result).toEqual({
      profileCreated: true,
      categoryCount: DEFAULT_CATEGORIES.length,
      accountCount: 1,
    });
    expect(getCounts()).toEqual({ executeCalls: 2, batchCalls: 1 });
  });

  it("throws when post-provision verification stays incomplete", async () => {
    const { database } = createMockDb([
      { profile_count: 0, category_count: 0, account_count: 0 },
      { profile_count: 1, category_count: 0, account_count: 1 },
    ]);

    await expect(
      ensureUserFoundationWithDatabase(database, { id: "user-3", name: "Bob" }),
    ).rejects.toThrow("Account initialization is not complete.");
  });
});
