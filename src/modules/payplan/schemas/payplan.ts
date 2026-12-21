import { z } from "zod";
import { isDateKey } from "@/lib/dates/calendar";
import { moneyString } from "@/lib/money/schema";
import { CATEGORY_ICON_NAMES } from "@/modules/categories/constants/category-icons";

export const payplanIdSchema = z.uuid("PayPlan not found.");
export const payplanItemIdSchema = z.uuid("PayPlan item not found.");
export const payplanItemKindSchema = z.enum(["expense", "saving"]);

const titleSchema = z
  .string()
  .trim()
  .min(1, "Enter a PayPlan title.")
  .max(80, "Title must be at most 80 characters.");

const optionalIconSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => value === null || CATEGORY_ICON_NAMES.includes(value),
    "Invalid icon selection.",
  );

export const payplanSlipSchema = z
  .object({
    title: titleSchema,
    salaryAmount: moneyString({
      formatMessage: "Salary must be a positive whole number of rupiah.",
      rangeMessage: "Salary exceeds the supported limit.",
    }),
    paydayDate: z
      .string()
      .trim()
      .refine(isDateKey, "Select a valid payday date."),
    nextPaydayDate: z
      .string()
      .trim()
      .refine(isDateKey, "Select a valid next payday date."),
  })
  .superRefine((data, ctx) => {
    if (
      isDateKey(data.paydayDate) &&
      isDateKey(data.nextPaydayDate) &&
      data.nextPaydayDate <= data.paydayDate
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["nextPaydayDate"],
        message: "Next payday must be after the payday date.",
      });
    }
  });

export const payplanItemInputSchema = z
  .object({
    kind: payplanItemKindSchema,
    categoryId: z
      .union([z.string().trim(), z.null(), z.undefined()])
      .transform((value) => (value && value.length > 0 ? value : null)),
    label: z
      .union([z.string().trim(), z.null(), z.undefined()])
      .transform((value) => (value && value.length > 0 ? value : null)),
    icon: optionalIconSchema,
    allocatedAmount: moneyString({
      formatMessage: "Allocation must be a positive whole number of rupiah.",
      rangeMessage: "Allocation exceeds the supported limit.",
    }),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "expense") {
      if (!data.categoryId || !z.uuid().safeParse(data.categoryId).success) {
        ctx.addIssue({
          code: "custom",
          path: ["categoryId"],
          message: "Select an expense category.",
        });
      }
      return;
    }

    if (!data.label || data.label.length < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["label"],
        message: "Enter a saving category name.",
      });
    } else if (data.label.length > 80) {
      ctx.addIssue({
        code: "custom",
        path: ["label"],
        message: "Saving category name must be at most 80 characters.",
      });
    }
  });

export const payplanItemsArraySchema = z
  .array(payplanItemInputSchema)
  .max(60, "Too many categories in one PayPlan.")
  .superRefine((items, ctx) => {
    const seenCategories = new Set<string>();
    items.forEach((item, index) => {
      if (item.kind === "expense" && item.categoryId) {
        if (seenCategories.has(item.categoryId)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "categoryId"],
            message: "Each expense category can only appear once per PayPlan.",
          });
        }
        seenCategories.add(item.categoryId);
      }
    });
  });

export const payplanSlipWithItemsSchema = payplanSlipSchema.and(
  z.object({
    items: payplanItemsArraySchema,
  }),
);

export const payplanReorderSchema = z.object({
  payplanId: payplanIdSchema,
  itemIds: z
    .array(payplanItemIdSchema)
    .min(1, "No items to reorder.")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Duplicate items cannot be reordered.",
    ),
});

export type PayplanItemKind = z.infer<typeof payplanItemKindSchema>;
export type PayplanSlipInput = z.infer<typeof payplanSlipSchema>;
export type PayplanItemInput = z.infer<typeof payplanItemInputSchema>;
