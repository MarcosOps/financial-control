import type { AccountTransfer, CashTransferDraft, FormsSnapshot } from "@financial/contracts";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";
import { getPostgres } from "@/lib/postgres";

const cashAccountCodes: Record<string, string> = {
  Cash: "CASH",
  RBC: "RBC_CASH",
  Wealthsimple: "WEALTHSIMPLE",
  Simple: "SIMPLE",
};

function cents(amount: number) {
  return Math.round(amount * 100);
}

export const postgresCashTransferService = {
  getSnapshot: (): Promise<FormsSnapshot> => postgresFormsService.getSnapshot(),

  async create(draft: CashTransferDraft): Promise<FormsSnapshot> {
    const fromCode = cashAccountCodes[draft.from];
    const toCode = cashAccountCodes[draft.to];
    const transferCents = cents(draft.amount);
    if (!fromCode || !toCode || fromCode === toCode) throw new Error("Choose two different cash accounts.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(draft.amount) || transferCents <= 0) {
      throw new Error("Enter a valid date and positive transfer amount.");
    }
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const accounts = await client.query<{ id: string; code: string }>(`
        SELECT id, code FROM accounts
        WHERE code = ANY($1::text[]) AND account_kind = 'cash' AND active = TRUE
        FOR UPDATE
      `, [[fromCode, toCode]]);
      const ids = new Map(accounts.rows.map((account) => [account.code, account.id]));
      const fromId = ids.get(fromCode);
      const toId = ids.get(toCode);
      if (!fromId || !toId) throw new Error("Cash account configuration was not found.");
      const available = await client.query<{ calculated_cents: string }>(`
        SELECT COALESCE((
          SELECT opening.calculated_cents FROM opening_balances opening
          WHERE opening.account_id = account.id ORDER BY opening.as_of_date DESC LIMIT 1
        ), 0)
        + COALESCE((
          SELECT SUM(CASE WHEN entry.entry_kind = 'income' THEN entry.amount_cents ELSE -entry.amount_cents END)
          FROM transactions entry WHERE entry.account_id = account.id AND entry.status = 'active'
        ), 0)
        + COALESCE((
          SELECT SUM(CASE WHEN transfer.from_account_id = account.id THEN -transfer.amount_cents ELSE transfer.amount_cents END)
          FROM account_transfers transfer
          WHERE transfer.status = 'active'
            AND (transfer.from_account_id = account.id OR transfer.to_account_id = account.id)
        ), 0) AS calculated_cents
        FROM accounts account WHERE account.id = $1
      `, [fromId]);
      if (Number(available.rows[0]?.calculated_cents ?? 0) < transferCents) {
        throw new Error(`${draft.from} calculated balance is insufficient for this transfer.`);
      }
      await client.query(`
        INSERT INTO account_transfers (transfer_date, from_account_id, to_account_id, amount_cents, transfer_kind)
        VALUES ($1::date, $2, $3, $4, 'manual')
      `, [draft.date, fromId, toId, transferCents]);
      await client.query("COMMIT");
      return postgresFormsService.getSnapshot();
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async history(): Promise<AccountTransfer[]> {
    const result = await getPostgres().query<{
      id: string; transfer_date: string; from_name: string; to_name: string;
      amount_cents: string; transfer_kind: "manual" | "reconciliation_payment" | "investment_contribution" | "investment_withdrawal"; details: string | null;
    }>(`
      SELECT transfer.id, transfer.transfer_date::text, source.name AS from_name,
        destination.name AS to_name, transfer.amount_cents, transfer.transfer_kind,
        line.details
      FROM account_transfers transfer
      JOIN accounts source ON source.id = transfer.from_account_id
      JOIN accounts destination ON destination.id = transfer.to_account_id
      LEFT JOIN reconciliation_lines line ON line.id = transfer.reconciliation_line_id
      WHERE transfer.status = 'active'
      ORDER BY transfer.transfer_date DESC, transfer.created_at DESC
      LIMIT 500
    `);
    return result.rows.map((row) => ({
      id: row.id, date: row.transfer_date, from: row.from_name, to: row.to_name,
      amount: Number(row.amount_cents) / 100, kind: row.transfer_kind,
      detail: row.details ?? undefined,
    }));
  },

  async voidManual(id: string): Promise<FormsSnapshot> {
    const client = await getPostgres().connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`
        UPDATE account_transfers
        SET status = 'voided', voided_at = NOW(), void_reason = 'Voided in transfers'
        WHERE id = $1 AND transfer_kind IN ('manual', 'investment_contribution', 'investment_withdrawal') AND status = 'active'
        RETURNING id
      `, [id]);
      if (!result.rowCount) throw new Error("Active user transfer was not found.");
      const contributionActivities = await client.query<{ source_activity_id: string | null }>(`
        UPDATE investment_contributions SET status = 'voided', voided_at = NOW()
        WHERE transfer_id = $1 AND status = 'active'
        RETURNING source_activity_id
      `, [id]);
      const withdrawnActivities = await client.query<{ source_activity_id: string }>(`
        UPDATE investment_cash_transfers
        SET status = 'voided', voided_at = NOW()
        WHERE cash_transfer_id = $1 AND status = 'active'
        RETURNING source_activity_id
      `, [id]);
      const activityIds = [
        ...contributionActivities.rows.flatMap((row) => row.source_activity_id ? [row.source_activity_id] : []),
        ...withdrawnActivities.rows.map((row) => row.source_activity_id),
      ];
      if (activityIds.length) {
        await client.query(`
          UPDATE investment_activities
          SET status = 'voided', voided_at = NOW()
          WHERE id = ANY($1::uuid[]) AND status = 'active'
        `, [activityIds]);
      }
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
