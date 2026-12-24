import type { FormsSnapshot, RegisteredSavingsDraft } from "@financial/contracts";
import type { PoolClient } from "pg";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";
import { getPostgres } from "@/lib/postgres";

function cents(amount: number) {
  return Math.round(amount * 100);
}

async function calculatedCashBalance(client: PoolClient, accountId: string) {
  const result = await client.query<{ calculated_cents: string }>(`
    SELECT COALESCE((SELECT opening.calculated_cents FROM opening_balances opening
      WHERE opening.account_id = account.id ORDER BY opening.as_of_date DESC LIMIT 1), 0)
      + COALESCE((SELECT SUM(CASE WHEN entry.entry_kind = 'income' THEN entry.amount_cents ELSE -entry.amount_cents END)
        FROM transactions entry WHERE entry.account_id = account.id AND entry.status = 'active'), 0)
      + COALESCE((SELECT SUM(CASE WHEN transfer.from_account_id = account.id THEN -transfer.amount_cents ELSE transfer.amount_cents END)
        FROM account_transfers transfer WHERE transfer.status = 'active'
          AND (transfer.from_account_id = account.id OR transfer.to_account_id = account.id)), 0) AS calculated_cents
    FROM accounts account WHERE account.id = $1
  `, [accountId]);
  return Number(result.rows[0]?.calculated_cents ?? 0);
}

export const postgresRegisteredSavingsService = {
  async create(draft: RegisteredSavingsDraft): Promise<FormsSnapshot> {
    const amountCents = cents(draft.amount);
    if (!/^(TFSA|RRSP)$/.test(draft.account) || !['contribution', 'withdrawal'].includes(draft.direction)
      || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(draft.amount) || amountCents <= 0) {
      throw new Error("Enter a registered account, date and positive amount.");
    }
    const portfolioCode = draft.account === 'TFSA' ? 'TFSA' : 'RRSP_WEALTHSIMPLE';
    const investmentTransferCode = draft.account === 'TFSA' ? 'INV_TFSA' : 'INV_RRSP_WEALTHSIMPLE';
    const fromCode = draft.direction === 'contribution' ? 'WEALTHSIMPLE' : investmentTransferCode;
    const toCode = draft.direction === 'contribution' ? investmentTransferCode : 'WEALTHSIMPLE';
    const client = await getPostgres().connect();
    try {
      await client.query('BEGIN');
      const accounts = await client.query<{ id: string; code: string }>(`
        SELECT id, code FROM accounts WHERE code = ANY($1::text[]) AND active = TRUE FOR UPDATE
      `, [[fromCode, toCode, draft.account]]);
      const accountIds = new Map(accounts.rows.map((row) => [row.code, row.id]));
      const fromId = accountIds.get(fromCode);
      const toId = accountIds.get(toCode);
      if (!fromId || !toId) throw new Error("Registered account configuration was not found.");
      if (draft.direction === 'contribution' && await calculatedCashBalance(client, fromId) < amountCents) {
        throw new Error("Wealthsimple calculated balance is insufficient for this contribution.");
      }
      const transfer = await client.query<{ id: string }>(`
        INSERT INTO account_transfers (transfer_date, from_account_id, to_account_id, amount_cents, transfer_kind)
        VALUES ($1::date, $2, $3, $4, $5) RETURNING id
      `, [draft.date, fromId, toId, amountCents, draft.direction === 'contribution' ? 'investment_contribution' : 'investment_withdrawal']);
      const activity = await client.query<{ id: string }>(`
        INSERT INTO investment_activities
          (account_code, activity_date, activity_kind, description, cash_amount_cents, cash_amount, source)
        VALUES ($1, $2::date, 'CASH_MOVEMENT', $3, $4, $5, 'manual')
        RETURNING id
      `, [portfolioCode, draft.date,
        draft.direction === 'contribution' ? 'Manual contribution from Wealthsimple' : 'Manual withdrawal to Wealthsimple',
        draft.direction === 'contribution' ? amountCents : -amountCents,
        (draft.direction === 'contribution' ? amountCents : -amountCents) / 100]);
      if (draft.direction === 'withdrawal') {
        await client.query(`
          INSERT INTO investment_cash_transfers
            (source_activity_id, transfer_date, from_account_code, destination_kind, destination_account_code,
             realization_kind, inference_method, amount_cents, affects_cash_balance, source, cash_transfer_id)
          VALUES ($1, $2::date, $3, 'WEALTHSIMPLE', 'WEALTHSIMPLE', $4, 'manual', $5, TRUE, 'manual', $6)
        `, [activity.rows[0].id, draft.date, portfolioCode, draft.realizationKind ?? 'OTHER', amountCents, transfer.rows[0].id]);
      }
      await client.query(`
        INSERT INTO investment_contributions
          (contribution_date, registered_account_id, direction, amount_cents, transfer_id, source, source_activity_id)
        VALUES ($1::date, $2, $3, $4, $5, 'manual', $6)
      `, [draft.date, accountIds.get(draft.account), draft.direction, amountCents, transfer.rows[0].id, activity.rows[0].id]);
      await client.query('COMMIT');
      return postgresFormsService.getSnapshot();
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },
};
