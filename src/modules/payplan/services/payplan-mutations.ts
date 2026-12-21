import "server-only";

import { sql } from "drizzle-orm";
import { hasPostgresErrorCode } from "@/db/errors";
import type { Database } from "@/db/types";
import type { PayplanItemKind } from "../schemas/payplan";

export type PayplanSlipWriteInput = {
  title: string;
  salaryAmount: bigint;
  paydayDate: string;
  nextPaydayDate: string;
};

export type PayplanItemWriteInput = {
  kind: PayplanItemKind;
  categoryId: string | null;
  label: string | null;
  icon: string | null;
  allocatedAmount: bigint;
};

type ReturnedId = { id: string };

export async function createOwnedPayplan(
  database: Database,
  userId: string,
  slip: PayplanSlipWriteInput,
  items: PayplanItemWriteInput[],
) {
  if (items.length === 0) {
    const result = await database.execute<ReturnedId>(sql`
      insert into payplans (
        user_id,
        title,
        salary_amount,
        payday_date,
        next_payday_date
      )
      values (
        ${userId},
        ${slip.title},
        ${slip.salaryAmount}::bigint,
        ${slip.paydayDate}::date,
        ${slip.nextPaydayDate}::date
      )
      returning id
    `);
    const created = result.rows[0];
    return created
      ? { ok: true as const, id: created.id }
      : { ok: false as const, reason: "unavailable" as const };
  }

  const expenseCategoryIds = Array.from(
    new Set(
      items
        .filter((item) => item.kind === "expense" && item.categoryId)
        .map((item) => item.categoryId as string),
    ),
  );

  const serializedItems = JSON.stringify(
    items.map((item, index) => ({
      kind: item.kind,
      category_id: item.kind === "expense" ? item.categoryId : null,
      label: item.kind === "saving" ? item.label : null,
      icon: item.kind === "saving" ? item.icon : null,
      allocated_amount: item.allocatedAmount.toString(),
      sort_order: index,
    })),
  );

  try {
    const result = await database.execute<ReturnedId>(sql`
      with requested_categories as (
        select distinct id::uuid as id
        from jsonb_array_elements_text(${JSON.stringify(expenseCategoryIds)}::jsonb) as id
      ),
      valid_categories as (
        select category.id
        from categories as category
        inner join requested_categories as requested
          on requested.id = category.id
        where category.user_id = ${userId}
          and category.type = 'expense'
          and category.status = 'active'
      ),
      inserted_plan as (
        insert into payplans (
          user_id,
          title,
          salary_amount,
          payday_date,
          next_payday_date
        )
        select
          ${userId},
          ${slip.title},
          ${slip.salaryAmount}::bigint,
          ${slip.paydayDate}::date,
          ${slip.nextPaydayDate}::date
        where (select count(*) from valid_categories) = ${expenseCategoryIds.length}
        returning id
      ),
      inserted_items as (
        insert into payplan_items (
          payplan_id,
          user_id,
          kind,
          category_id,
          label,
          icon,
          allocated_amount,
          sort_order
        )
        select
          inserted_plan.id,
          ${userId},
          item.kind::payplan_item_kind,
          item.category_id::uuid,
          item.label,
          item.icon,
          item.allocated_amount::bigint,
          item.sort_order
        from inserted_plan
        cross join jsonb_to_recordset(${serializedItems}::jsonb) as item(
          kind text,
          category_id text,
          label text,
          icon text,
          allocated_amount text,
          sort_order integer
        )
        returning id
      )
      select id from inserted_plan
    `);
    const created = result.rows[0];
    return created
      ? { ok: true as const, id: created.id }
      : { ok: false as const, reason: "category-unavailable" as const };
  } catch (error) {
    if (hasPostgresErrorCode(error, "23505")) {
      return { ok: false as const, reason: "duplicate" as const };
    }
    throw error;
  }
}

export async function updateOwnedPayplanSlip(
  database: Database,
  userId: string,
  payplanId: string,
  slip: PayplanSlipWriteInput,
) {
  const result = await database.execute<ReturnedId>(sql`
    update payplans
    set
      title = ${slip.title},
      salary_amount = ${slip.salaryAmount}::bigint,
      payday_date = ${slip.paydayDate}::date,
      next_payday_date = ${slip.nextPaydayDate}::date,
      updated_at = now()
    where id = ${payplanId}::uuid
      and user_id = ${userId}
    returning id
  `);
  return result.rows[0] ?? null;
}

export async function deleteOwnedPayplan(
  database: Database,
  userId: string,
  payplanId: string,
) {
  const result = await database.execute<ReturnedId>(sql`
    delete from payplans
    where id = ${payplanId}::uuid
      and user_id = ${userId}
    returning id
  `);
  return result.rows[0] ?? null;
}

export async function addOwnedPayplanItem(
  database: Database,
  userId: string,
  payplanId: string,
  item: PayplanItemWriteInput,
) {
  try {
    const result = await database.execute<ReturnedId>(sql`
      with owned_plan as (
        select id
        from payplans
        where id = ${payplanId}::uuid
          and user_id = ${userId}
      ),
      next_order as (
        select coalesce(max(sort_order) + 1, 0) as sort_order
        from payplan_items
        where payplan_id = ${payplanId}::uuid
          and user_id = ${userId}
      ),
      valid_category as (
        select id
        from categories
        where ${item.kind}::payplan_item_kind = 'expense'
          and id = ${item.categoryId}::uuid
          and user_id = ${userId}
          and type = 'expense'
          and status = 'active'
      )
      insert into payplan_items (
        payplan_id,
        user_id,
        kind,
        category_id,
        label,
        icon,
        allocated_amount,
        sort_order
      )
      select
        owned_plan.id,
        ${userId},
        ${item.kind}::payplan_item_kind,
        case when ${item.kind}::payplan_item_kind = 'expense' then ${item.categoryId}::uuid else null end,
        case when ${item.kind}::payplan_item_kind = 'saving' then ${item.label} else null end,
        case when ${item.kind}::payplan_item_kind = 'saving' then ${item.icon} else null end,
        ${item.allocatedAmount}::bigint,
        next_order.sort_order
      from owned_plan
      cross join next_order
      where (
        ${item.kind}::payplan_item_kind = 'saving'
        or exists (select 1 from valid_category)
      )
      returning id
    `);
    return result.rows[0]
      ? { ok: true as const, id: result.rows[0].id }
      : { ok: false as const, reason: "unavailable" as const };
  } catch (error) {
    if (hasPostgresErrorCode(error, "23505")) {
      return { ok: false as const, reason: "duplicate" as const };
    }
    throw error;
  }
}

export async function updateOwnedPayplanItem(
  database: Database,
  userId: string,
  payplanId: string,
  itemId: string,
  item: PayplanItemWriteInput,
) {
  try {
    const result = await database.execute<ReturnedId>(sql`
      update payplan_items as target
      set
        kind = ${item.kind}::payplan_item_kind,
        category_id = case
          when ${item.kind}::payplan_item_kind = 'expense' then ${item.categoryId}::uuid
          else null
        end,
        label = case
          when ${item.kind}::payplan_item_kind = 'saving' then ${item.label}
          else null
        end,
        icon = case
          when ${item.kind}::payplan_item_kind = 'saving' then ${item.icon}
          else null
        end,
        allocated_amount = ${item.allocatedAmount}::bigint,
        updated_at = now()
      where target.id = ${itemId}::uuid
        and target.payplan_id = ${payplanId}::uuid
        and target.user_id = ${userId}
        and (
          ${item.kind}::payplan_item_kind = 'saving'
          or (
            target.kind = 'expense'
            and target.category_id = ${item.categoryId}::uuid
          )
          or exists (
            select 1 from categories as category
            where category.id = ${item.categoryId}::uuid
              and category.user_id = ${userId}
              and category.type = 'expense'
              and category.status = 'active'
          )
        )
      returning target.id
    `);
    return result.rows[0]
      ? { ok: true as const, id: result.rows[0].id }
      : { ok: false as const, reason: "unavailable" as const };
  } catch (error) {
    if (hasPostgresErrorCode(error, "23505")) {
      return { ok: false as const, reason: "duplicate" as const };
    }
    throw error;
  }
}

export async function deleteOwnedPayplanItem(
  database: Database,
  userId: string,
  payplanId: string,
  itemId: string,
) {
  const result = await database.execute<ReturnedId>(sql`
    delete from payplan_items
    where id = ${itemId}::uuid
      and payplan_id = ${payplanId}::uuid
      and user_id = ${userId}
    returning id
  `);
  return result.rows[0] ?? null;
}

export async function reorderOwnedPayplanItems(
  database: Database,
  userId: string,
  payplanId: string,
  orderedItemIds: string[],
) {
  const payload = JSON.stringify(
    orderedItemIds.map((id, index) => ({ id, sort_order: index })),
  );

  const result = await database.execute<ReturnedId>(sql`
    with desired as (
      select
        entry.id::uuid as id,
        entry.sort_order
      from jsonb_to_recordset(${payload}::jsonb) as entry(
        id text,
        sort_order integer
      )
    ),
    existing as (
      select id
      from payplan_items
      where payplan_id = ${payplanId}::uuid
        and user_id = ${userId}
    ),
    matched as (
      select desired.id, desired.sort_order
      from desired
      inner join existing on existing.id = desired.id
    ),
    valid_set as (
      select
        (select count(*) from existing) = ${orderedItemIds.length}
        and (select count(*) from matched) = ${orderedItemIds.length}
        as ok
    )
    update payplan_items as target
    set
      sort_order = matched.sort_order,
      updated_at = now()
    from matched
    cross join valid_set
    where valid_set.ok
      and target.id = matched.id
      and target.payplan_id = ${payplanId}::uuid
      and target.user_id = ${userId}
    returning target.id
  `);

  return result.rows.length === orderedItemIds.length;
}
