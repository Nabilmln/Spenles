import { describe, expect, it, vi } from "vitest";
import { SplitBillCalculationError } from "./calculator";
import { calculationMessage } from "./action-helpers";

describe("split-bill action error sanitization", () => {
  it("preserves domain SplitBillCalculationError messages", () => {
    const domainError = new SplitBillCalculationError(
      "unassigned",
      "Each item needs a participant.",
    );
    expect(calculationMessage(domainError)).toBe("Each item needs a participant.");
  });

  it("hides raw database or internal error messages behind a safe fallback", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const dbError = Object.assign(new Error("Failed query"), {
      cause: { message: 'insert or update on table "split_bills" violates constraint "fk_secret"' },
    });

    const result = calculationMessage(dbError);
    expect(result).toBe("The bill could not be processed. Please try again.");
    expect(result).not.toContain("split_bills");
    expect(result).not.toContain("fk_secret");
    expect(errorSpy).toHaveBeenCalledOnce();
    errorSpy.mockRestore();
  });
});
