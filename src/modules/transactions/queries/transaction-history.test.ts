import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { and } from "drizzle-orm";

vi.mock("@/db", () => ({ db: {} }));

import { conditions } from "./transaction-search";
import { listTransactionHistory } from "./transaction-history";
import type { TransactionFilters } from "../schemas/transaction-filters";
import type { Database } from "@/db/types";

const baseFilters: TransactionFilters = {
  q: "",
  sort: "transactionAt",
  direction: "desc",
  page: 1,
  pageSize: 15,
};

describe("transaction-history query parameterization", () => {
  it("parameterizes single quotes and SQL injection payloads in search queries", () => {
    const dialect = new PgDialect();
    const payload = "O'Reilly') or 1=1 -- %_\\";
    const where = and(...conditions("user-1", { ...baseFilters, q: payload }));
    const built = dialect.sqlToQuery(where!);

    expect(built.sql).not.toContain("O'Reilly");
    expect(built.sql).not.toContain("or 1=1");
    expect(built.params).toContain("%O'Reilly') or 1=1 -- \\%\\_\\\\%");
  });

  it("uses pageSize + 1 lookahead to compute hasMore without a separate count query", async () => {
    let selectCalls = 0;
    let requestedLimit: number | undefined;
    const rowsPlusOne = Array.from({ length: 16 }, (_, index) => ({
      id: `tx-${index + 1}`,
      type: "expense" as const,
      amount: 25000n,
      transactionAt: new Date("2026-12-20T10:00:00.000Z"),
      note: "O'Reilly book",
      categoryName: "Education",
      categoryId: "cat-1",
      categoryIcon: "book",
    }));

    const mockDb = {
      select: () => {
        selectCalls += 1;
        const chain = {
          from: () => chain,
          innerJoin: () => chain,
          where: () => chain,
          orderBy: () => chain,
          limit: (value: number) => {
            requestedLimit = value;
            return chain;
          },
          offset: () => Promise.resolve(rowsPlusOne),
        };
        return chain;
      },
    } as unknown as Database;

    const result = await listTransactionHistory(
      "user-1",
      { ...baseFilters, q: "O'Reilly" },
      mockDb,
    );

    expect(selectCalls).toBe(1);
    expect(requestedLimit).toBe(16);
    expect(result.hasMore).toBe(true);
    expect(result.rows).toHaveLength(15);
    expect(result.rows[0]).toMatchObject({
      id: "tx-1",
      amount: "25000",
      note: "O'Reilly book",
    });
  });
});
