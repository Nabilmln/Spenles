import { describe, expect, it } from "vitest";
import {
  payplanItemInputSchema,
  payplanItemsArraySchema,
  payplanReorderSchema,
  payplanSlipSchema,
} from "./payplan";

const CAT_A = "11111111-1111-4111-8111-111111111111";
const CAT_B = "22222222-2222-4222-8222-222222222222";
const PLAN_ID = "33333333-3333-4333-8333-333333333333";

describe("payplanSlipSchema", () => {
  it("accepts valid salary slip dates and whole rupiah amount", () => {
    const parsed = payplanSlipSchema.safeParse({
      title: "December Salary",
      salaryAmount: "10000000",
      paydayDate: "2026-11-25",
      nextPaydayDate: "2026-12-25",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects nextPaydayDate on or before paydayDate", () => {
    const sameDay = payplanSlipSchema.safeParse({
      title: "December Salary",
      salaryAmount: "10000000",
      paydayDate: "2026-11-25",
      nextPaydayDate: "2026-11-25",
    });
    expect(sameDay.success).toBe(false);

    const earlier = payplanSlipSchema.safeParse({
      title: "December Salary",
      salaryAmount: "10000000",
      paydayDate: "2026-11-25",
      nextPaydayDate: "2026-11-20",
    });
    expect(earlier.success).toBe(false);
  });

  it("rejects zero or negative salary amounts", () => {
    expect(
      payplanSlipSchema.safeParse({
        title: "Salary",
        salaryAmount: "0",
        paydayDate: "2026-11-25",
        nextPaydayDate: "2026-12-25",
      }).success,
    ).toBe(false);
  });
});

describe("payplanItemInputSchema & payplanItemsArraySchema", () => {
  it("requires categoryId for expense items and label for saving items", () => {
    expect(
      payplanItemInputSchema.safeParse({
        kind: "expense",
        categoryId: "",
        label: null,
        icon: null,
        allocatedAmount: "500000",
      }).success,
    ).toBe(false);

    expect(
      payplanItemInputSchema.safeParse({
        kind: "saving",
        categoryId: null,
        label: "Emergency Fund",
        icon: "wallet",
        allocatedAmount: "1500000",
      }).success,
    ).toBe(true);
  });

  it("rejects duplicate expense categories in one slip", () => {
    const res = payplanItemsArraySchema.safeParse([
      {
        kind: "expense",
        categoryId: CAT_A,
        label: null,
        icon: null,
        allocatedAmount: "500000",
      },
      {
        kind: "expense",
        categoryId: CAT_A,
        label: null,
        icon: null,
        allocatedAmount: "300000",
      },
    ]);
    expect(res.success).toBe(false);
  });

  it("allows multiple saving items with distinct labels", () => {
    const res = payplanItemsArraySchema.safeParse([
      {
        kind: "expense",
        categoryId: CAT_A,
        label: null,
        icon: null,
        allocatedAmount: "500000",
      },
      {
        kind: "saving",
        categoryId: null,
        label: "Emergency Fund",
        icon: "wallet",
        allocatedAmount: "1000000",
      },
      {
        kind: "saving",
        categoryId: null,
        label: "Vacation",
        icon: "plane",
        allocatedAmount: "500000",
      },
    ]);
    expect(res.success).toBe(true);
  });
});

describe("payplanReorderSchema", () => {
  it("rejects duplicate item IDs", () => {
    expect(
      payplanReorderSchema.safeParse({
        payplanId: PLAN_ID,
        itemIds: [CAT_A, CAT_A],
      }).success,
    ).toBe(false);

    expect(
      payplanReorderSchema.safeParse({
        payplanId: PLAN_ID,
        itemIds: [CAT_A, CAT_B],
      }).success,
    ).toBe(true);
  });
});
