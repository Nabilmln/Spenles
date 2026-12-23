import type { PreparedSplitBillDraft } from "./draft-mutations";
import { SplitBillCalculationError } from "./calculator";

export function preparedCalculationInput(input: PreparedSplitBillDraft) {
  return {
    discountMode: input.discountMode,
    fixedDiscountAmount: input.fixedDiscountAmount,
    discountBps: input.discountBps,
    billTaxMode: input.billTaxMode,
    fixedBillTaxAmount: input.fixedBillTaxAmount,
    billTaxBps: input.billTaxBps,
    serviceChargeBps: input.serviceChargeBps,
    participants: input.participants,
    items: input.items.map((item) => ({
      ...item,
      assignments: input.assignments
        .filter((assignment) => assignment.itemId === item.id)
        .map((assignment) => ({
          id: assignment.id,
          participantId: assignment.participantId,
        })),
    })),
  };
}

export function calculationMessage(error: unknown): string {
  if (error instanceof SplitBillCalculationError) {
    return error.message;
  }
  console.error("[split-bills] bill processing failed:", error);
  return "The bill could not be processed. Please try again.";
}
