import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { pushMock, reorderMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  reorderMock: vi.fn(async () => ({ success: "Order updated." })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: pushMock, back: vi.fn() }),
}));

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

vi.mock("../actions/payplan-actions", () => ({
  createPayplanAction: vi.fn(async () => ({
    success: "PayPlan saved.",
    redirectTo: "/payplan/11111111-1111-4111-8111-111111111111",
  })),
  updatePayplanSlipAction: vi.fn(async () => ({ success: "PayPlan updated." })),
  deletePayplanAction: vi.fn(async () => ({ success: "PayPlan deleted." })),
  addPayplanItemAction: vi.fn(async () => ({ success: "Category added." })),
  updatePayplanItemAction: vi.fn(async () => ({ success: "Category updated." })),
  deletePayplanItemAction: vi.fn(async () => ({ success: "Category removed." })),
  reorderPayplanItemsAction: reorderMock,
}));

import type { PayplanListData, PayplanSlipRow } from "../queries/payplans";
import { PayplanDetail } from "./payplan-detail";
import { PayplanList } from "./payplan-list";

afterEach(() => {
  cleanup();
  pushMock.mockReset();
  reorderMock.mockClear();
});

const sampleSlip: PayplanSlipRow = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "December Payday",
  salaryAmount: "10000000",
  paydayDate: "2026-11-25",
  nextPaydayDate: "2026-12-25",
  effectiveEndDate: "2026-12-24",
  totalSpent: "10500000",
  remainingSalary: "-500000",
  totalAllocated: "10000000",
  totalExpenseAllocated: "8000000",
  totalSavingAllocated: "2000000",
  unallocatedSalary: "0",
  percentageBps: "10500",
  remainingPercentageBps: "0",
  status: "exceeded",
  expenseCount: 1,
  savingCount: 1,
  items: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      payplanId: "11111111-1111-4111-8111-111111111111",
      kind: "expense",
      categoryId: "33333333-3333-4333-8333-333333333333",
      name: "Food & Drinks",
      icon: "utensils",
      allocatedAmount: "8000000",
      spentAmount: "10500000",
      remainingAmount: "-2500000",
      preservedAmount: "0",
      cutAmount: "0",
      percentageBps: "13125",
      remainingPercentageBps: "0",
      status: "exceeded",
      sortOrder: 0,
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      payplanId: "11111111-1111-4111-8111-111111111111",
      kind: "saving",
      categoryId: null,
      name: "Emergency Fund",
      icon: "wallet",
      allocatedAmount: "2000000",
      spentAmount: "0",
      remainingAmount: "0",
      preservedAmount: "0",
      cutAmount: "2000000",
      percentageBps: "0",
      remainingPercentageBps: "0",
      status: "exceeded",
      sortOrder: 1,
    },
  ],
};

const partialSlip: PayplanSlipRow = {
  ...sampleSlip,
  totalSpent: "2000000",
  remainingSalary: "8000000",
  totalAllocated: "6000000",
  totalExpenseAllocated: "6000000",
  totalSavingAllocated: "0",
  unallocatedSalary: "4000000",
  percentageBps: "2000",
  remainingPercentageBps: "8000",
  status: "safe",
  savingCount: 0,
  items: [
    {
      ...sampleSlip.items[0],
      allocatedAmount: "6000000",
      spentAmount: "2000000",
      remainingAmount: "4000000",
      percentageBps: "3333",
      remainingPercentageBps: "6667",
      status: "safe",
    },
  ],
};

const listData: PayplanListData = {
  totals: {
    totalIncome: "10000000",
    totalRemaining: "-500000",
  },
  slips: [sampleSlip],
};

const categories = [
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Food & Drinks",
    icon: "utensils",
  },
];

describe("PayplanList", () => {
  it("renders summary totals including negative remaining salary and slip cards", () => {
    render(<PayplanList data={listData} categories={categories} />);

    expect(screen.getByText("Total Income")).toBeInTheDocument();
    expect(screen.getByText("Total Remaining")).toBeInTheDocument();
    expect(screen.getByText("Rp 10.000.000")).toBeInTheDocument();
    expect(screen.getAllByText("− Rp 500.000").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("December Payday")).toBeInTheDocument();
    expect(screen.getByText("25 Nov - 24 Dec")).toBeInTheDocument();
    expect(screen.queryByText("Over salary")).not.toBeInTheDocument();
    expect(screen.queryByText(/0%\s*left/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Spent:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/expense ·/i)).not.toBeInTheDocument();

    const bar = screen.getByRole("progressbar", {
      name: "Remaining salary progress for December Payday",
    });
    expect(bar).toHaveAttribute("aria-valuetext", "0% left");
    expect(bar.querySelector(".payplan-progress-fill-animated")).toBeNull();
  });

  it("renders the dashed skeleton add slip button and opens the slip-only create sheet", () => {
    render(<PayplanList data={listData} categories={categories} />);

    const addButton = screen.getByRole("button", { name: "Add PayPlan slip" });
    expect(addButton).toHaveClass("border-dashed");

    fireEvent.click(addButton);
    expect(screen.getByRole("dialog", { name: "Create PayPlan" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue to categories" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Salary allocations")).not.toBeInTheDocument();
  });

  it("opens the slip action sheet with duplicate, edit, and delete", () => {
    render(<PayplanList data={listData} categories={categories} />);

    fireEvent.click(screen.getByRole("button", { name: "Actions for December Payday" }));
    expect(screen.getByRole("button", { name: "Duplicate slip" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit slip" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete slip" })).toBeInTheDocument();
  });

  it("shows a tailored empty message when there are no slips yet", () => {
    render(
      <PayplanList
        data={{ totals: { totalIncome: "0", totalRemaining: "0" }, slips: [] }}
        categories={categories}
      />,
    );
    expect(screen.getByText("No payday slips yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add PayPlan slip" })).toBeInTheDocument();
  });
});

describe("PayplanDetail", () => {
  it("renders per-card three-dot actions without top Edit, slip settings, or move buttons", () => {
    render(<PayplanDetail slip={sampleSlip} categories={categories} />);

    expect(screen.getByText("Food & Drinks")).toBeInTheDocument();
    expect(screen.getByText("Emergency Fund")).toBeInTheDocument();
    expect(screen.getByText("25 Nov - 24 Dec")).toBeInTheDocument();
    expect(screen.getByLabelText("Primary salary")).toBeInTheDocument();
    expect(screen.getByLabelText("Primary salary")).toHaveTextContent("− Rp 500.000");
    expect(screen.getByLabelText("Slip summary")).toBeInTheDocument();
    expect(screen.getByText("Expense · Over budget")).toBeInTheDocument();
    expect(screen.getByText("Saving · Depleted")).toBeInTheDocument();
    expect(screen.queryByText("Safe")).not.toBeInTheDocument();
    expect(screen.queryByText(/Left:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete slip" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Move .* up/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Actions for Food & Drinks" }));
    expect(screen.getByRole("button", { name: "Edit category" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete category" })).toBeInTheDocument();
  });

  it("animates progress bars when remaining > 0 and prompts a slide-up modal before leaving with unsaved reorder", async () => {
    render(
      <div>
        <a href="/dashboard">Home</a>
        <PayplanDetail slip={sampleSlip} categories={categories} />
      </div>,
    );

    const zeroBar = screen.getByRole("progressbar", {
      name: "Remaining salary progress",
    });
    expect(zeroBar.querySelector(".payplan-progress-fill-animated")).toBeNull();

    const grip = screen.getByRole("button", { name: "Reorder Food & Drinks" });
    fireEvent.keyDown(grip, { key: "ArrowDown" });
    expect(reorderMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(
      screen.getByRole("dialog", { name: "Save category order?" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save order" }));
    await waitFor(() => expect(reorderMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith("/dashboard");
  });

  it("provides a dashed skeleton card for adding categories and opens the calculator with live remaining budget", () => {
    render(<PayplanDetail slip={partialSlip} categories={categories} />);

    const salaryBar = screen.getByRole("progressbar", {
      name: "Remaining salary progress",
    });
    expect(salaryBar).toHaveAttribute("aria-valuenow", "80");
    expect(salaryBar.querySelector(".payplan-progress-fill-animated")).not.toBeNull();

    const itemBar = screen.getByRole("progressbar", {
      name: "Food & Drinks progress",
    });
    expect(itemBar).toHaveAttribute("aria-valuetext", "66,67% left");
    expect(itemBar.querySelector(".payplan-progress-fill-animated")).not.toBeNull();
    expect(screen.getByText("66,67% left")).toBeInTheDocument();
    expect(screen.getAllByText("Rp 4.000.000").length).toBeGreaterThanOrEqual(2);

    const addCategoryBtn = screen.getByRole("button", {
      name: "Add category budget",
    });
    expect(addCategoryBtn).toHaveClass("border-dashed");

    fireEvent.click(addCategoryBtn);
    expect(
      screen.getByRole("dialog", { name: "Add allocation" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Enter amount/i }));
    expect(
      screen.getByRole("dialog", { name: "Amount calculator" }),
    ).toBeInTheDocument();

    const remainingOutput = screen.getByRole("status", {
      name: "Remaining budget",
    });
    expect(remainingOutput).toHaveTextContent("Remaining budget: Rp 4.000.000");

    fireEvent.click(screen.getByRole("button", { name: "1" }));
    fireEvent.click(screen.getByRole("button", { name: "Insert three zeros" }));
    fireEvent.click(screen.getByRole("button", { name: "Insert three zeros" }));

    expect(remainingOutput).toHaveTextContent("Remaining budget: Rp 3.000.000");

    fireEvent.keyDown(window, { key: "Backspace" });
    fireEvent.keyDown(window, { key: "Backspace" });
    fireEvent.keyDown(window, { key: "Backspace" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    expect(remainingOutput).toHaveTextContent("Remaining budget: Rp 3.000.000");

    fireEvent.keyDown(window, { key: "c" });
    fireEvent.keyDown(window, { key: "5" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "0" });
    expect(remainingOutput).toHaveTextContent("Remaining budget: Rp 3.500.000");
    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("button", { name: /Rp\s*500\.000/i })).toBeInTheDocument();
  });

  it("shows a tailored empty message when a slip has no categories yet", () => {
    render(
      <PayplanDetail
        slip={{ ...partialSlip, items: [] }}
        categories={categories}
      />,
    );
    expect(
      screen.getByText("No category budgets added to this slip yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add category budget" }),
    ).toBeInTheDocument();
  });
});
