import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Database } from "@/db/types";
import type { AccountType } from "../constants/account-types";

export type AccountBalanceRow = {
  id: string;
  name: string;
  type: AccountType;
  status: "active" | "archived";
  systemKey: string | null;
  openingBalance: string;
  balance: string;
};

type RawAccountRow = {
  id: string;
  name: string;
  type: AccountBalanceRow["type"];
  status: AccountBalanceRow["status"];
  system_key: string | null;
  opening_balance: string;
  balance: string;
};

const balanceExpression = sql`
  (
    account.opening_balance
    + coalesce((
      select sum(case when transaction.type = 'income' then transaction.amount else -transaction.amount end)
      from transactions as transaction
      where transaction.user_id = account.user_id
        and transaction.account_id = account.id
        and transaction.deleted_at is null
    ), 0)
    + coalesce((
      select sum(transfer.amount)
      from transfers as transfer
      where transfer.user_id = account.user_id
        and transfer.destination_account_id = account.id
    ), 0)
    - coalesce((
      select sum(transfer.amount)
      from transfers as transfer
      where transfer.user_id = account.user_id
        and transfer.source_account_id = account.id
    ), 0)
  )
`;

function mapRow(row: RawAccountRow): AccountBalanceRow {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    status: row.status,
    systemKey: row.system_key,
    openingBalance: row.opening_balance,
    balance: row.balance,
  };
}

export async function listOwnedAccounts(
  userId: string,
  database: Database = db,
) {
  const result = await database.execute<RawAccountRow>(sql`
    with tx_totals as (
      select
        account_id,
        sum(case when type = 'income' then amount else -amount end) as net
      from transactions
      where user_id = ${userId}
        and deleted_at is null
      group by account_id
    ),
    transfer_in as (
      select
        destination_account_id as account_id,
        sum(amount) as total
      from transfers
      where user_id = ${userId}
      group by destination_account_id
    ),
    transfer_out as (
      select
        source_account_id as account_id,
        sum(amount) as total
      from transfers
      where user_id = ${userId}
      group by source_account_id
    )
    select
      account.id,
      account.name,
      account.type,
      account.status,
      account.system_key,
      account.opening_balance::text,
      (
        account.opening_balance
        + coalesce(tx_totals.net, 0)
        + coalesce(transfer_in.total, 0)
        - coalesce(transfer_out.total, 0)
      )::text as balance
    from accounts as account
    left join tx_totals on tx_totals.account_id = account.id
    left join transfer_in on transfer_in.account_id = account.id
    left join transfer_out on transfer_out.account_id = account.id
    where account.user_id = ${userId}
    order by
      lower(account.name),
      account.id
  `);
  return result.rows.map(mapRow);
}

export async function getOwnedAccount(
  userId: string,
  accountId: string,
  database: Database = db,
) {
  const result = await database.execute<RawAccountRow>(sql`
    select
      account.id,
      account.name,
      account.type,
      account.status,
      account.system_key,
      account.opening_balance::text,
      ${balanceExpression}::text as balance
    from accounts as account
    where account.user_id = ${userId}
      and account.id = ${accountId}::uuid
    limit 1
  `);
  return result.rows[0] ? mapRow(result.rows[0]) : null;
}

export async function listOwnedAccountOptions(
  userId: string,
  database: Database = db,
) {
  const result = await database.execute<{ id: string; name: string }>(sql`
    select id, name
    from accounts
    where user_id = ${userId}
      and currency = 'IDR'
    order by lower(name), id
  `);
  return result.rows;
}

export async function getSavingsBalanceTotal(
  userId: string,
  database: Database = db,
) {
  const result = await database.execute<{ total: string }>(sql`
    select coalesce(sum(${balanceExpression}), 0)::text as total
    from accounts as account
    where account.user_id = ${userId}
      and account.type = 'savings'
  `);
  return BigInt(result.rows[0]?.total ?? "0");
}

type SavingsFlowRow = { saved_in: string; saved_out: string };

export async function getPeriodSavings(
  userId: string,
  start: Date,
  end: Date,
  database: Database = db,
) {
  const result = await database.execute<SavingsFlowRow>(sql`
    select
      coalesce(sum(
        case when destination.type = 'savings' then transfer.amount else 0 end
      ), 0)::text as saved_in,
      coalesce(sum(
        case when source.type = 'savings' then transfer.amount else 0 end
      ), 0)::text as saved_out
    from transfers as transfer
    inner join accounts as source
      on source.id = transfer.source_account_id
      and source.user_id = transfer.user_id
    inner join accounts as destination
      on destination.id = transfer.destination_account_id
      and destination.user_id = transfer.user_id
    where transfer.user_id = ${userId}
      and transfer.reversal_of_id is null
      and transfer.transferred_at >= ${start}
      and transfer.transferred_at < ${end}
      and not exists (
        select 1 from transfers as reversal
        where reversal.reversal_of_id = transfer.id
          and reversal.user_id = transfer.user_id
      )
      and (source.type = 'savings' or destination.type = 'savings')
  `);
  const row = result.rows[0] ?? { saved_in: "0", saved_out: "0" };
  const savedIn = BigInt(row.saved_in);
  const savedOut = BigInt(row.saved_out);
  return {
    savedIn,
    savedOut,
    net: savedIn - savedOut,
  };
}
