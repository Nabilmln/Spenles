import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { categories } from "./categories";
import { profiles } from "./profiles";

export const payplanItemKind = pgEnum("payplan_item_kind", [
  "expense",
  "saving",
]);

export const payplans = pgTable(
  "payplans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    title: varchar("title", { length: 80 }).notNull(),
    salaryAmount: bigint("salary_amount", { mode: "bigint" }).notNull(),
    paydayDate: date("payday_date").notNull(),
    nextPaydayDate: date("next_payday_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("payplans_title_not_blank", sql`length(trim(${table.title})) > 0`),
    check("payplans_salary_positive", sql`${table.salaryAmount} > 0`),
    check(
      "payplans_salary_safe",
      sql`${table.salaryAmount} <= 9007199254740991`,
    ),
    check(
      "payplans_dates_valid",
      sql`${table.nextPaydayDate} > ${table.paydayDate}`,
    ),
    unique("payplans_id_user_id_uidx").on(table.id, table.userId),
    index("payplans_user_payday_idx").on(
      table.userId,
      table.paydayDate,
      table.id,
    ),
  ],
);

export const payplanItems = pgTable(
  "payplan_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    payplanId: uuid("payplan_id").notNull(),
    userId: text("user_id").notNull(),
    kind: payplanItemKind("kind").notNull(),
    categoryId: uuid("category_id"),
    label: varchar("label", { length: 80 }),
    icon: varchar("icon", { length: 64 }),
    allocatedAmount: bigint("allocated_amount", { mode: "bigint" }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "payplan_items_payplan_owner_fk",
      columns: [table.payplanId, table.userId],
      foreignColumns: [payplans.id, payplans.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "payplan_items_category_owner_fk",
      columns: [table.categoryId, table.userId],
      foreignColumns: [categories.id, categories.userId],
    }).onDelete("restrict"),
    check("payplan_items_amount_positive", sql`${table.allocatedAmount} > 0`),
    check(
      "payplan_items_amount_safe",
      sql`${table.allocatedAmount} <= 9007199254740991`,
    ),
    check("payplan_items_sort_non_negative", sql`${table.sortOrder} >= 0`),
    check(
      "payplan_items_kind_valid",
      sql`(
        ${table.kind} = 'expense'
        and ${table.categoryId} is not null
        and ${table.label} is null
      ) or (
        ${table.kind} = 'saving'
        and ${table.categoryId} is null
        and ${table.label} is not null
        and length(trim(${table.label})) > 0
      )`,
    ),
    uniqueIndex("payplan_items_payplan_category_uidx")
      .on(table.payplanId, table.categoryId)
      .where(sql`${table.categoryId} is not null`),
    index("payplan_items_payplan_sort_idx").on(
      table.payplanId,
      table.sortOrder,
      table.id,
    ),
    index("payplan_items_user_category_idx").on(
      table.userId,
      table.categoryId,
    ),
  ],
);

export type Payplan = typeof payplans.$inferSelect;
export type NewPayplan = typeof payplans.$inferInsert;
export type PayplanItem = typeof payplanItems.$inferSelect;
export type NewPayplanItem = typeof payplanItems.$inferInsert;
