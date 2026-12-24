import type { FormsSnapshot, InvestmentCashTransferDraft } from "@financial/contracts";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";
import { getPostgres } from "@/lib/postgres";

const accountCodes = {
  NON_REGISTERED: "INV_NON_REGISTERED",
  TFSA: "INV_TFSA",
  RRSP_WEALTHSIMPLE: "INV_RRSP_WEALTHSIMPLE",
  CRYPTO: "INV_CRYPTO",
} as const;

function cents(value: number) {
  return Math.round(value * 100);
}

export const postgresInvestmentCashTransferService = {
  async create(draft: InvestmentCashTransferDraft): Promise<FormsSnapshot> {
    const amountCents = cents(draft.amount);
    if (!(draft.account in accountCodes) || !["DIVIDEND", "SALE_PROCEEDS", "OTHER"].includes(draft.realizationKind)
      || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(draft.amount) || amountCents <= 0) {
      throw new Error("Choose an investment account, date, realized-cash type and positive amount.");
    }
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const accounts = await client.query<{ id: string; code: string }>(`
        SELECT id, code FROM accounts
        WHERE code = ANY($1::text[]) AND active = TRUE
        FOR UPDATE
      `, [[accountCodes[draft.account], "WEALTHSIMPLE"]]);
      const accountIds = new Map(accounts.rows.map((row) => [row.code, row.id]));
      const fromAccountId = accountIds.get(accountCodes[draft.account]);
      const wealthsimpleId = accountIds.get("WEALTHSIMPLE");
      if (!fromAccountId || !wealthsimpleId) throw new Error("Investment transfer account configuration was not found.");

      const activity = await client.query<{ id: string }>(`
        INSERT INTO investment_activities
          (account_code, activity_date, activity_kind, description, cash_amount_cents, cash_amount, source)
        VALUES ($1, $2::date, 'CASH_MOVEMENT', $3, $4, $5, 'manual')
        RETURNING id
      `, [draft.account, draft.date, `Manual transfer to Wealthsimple (${draft.realizationKind})`, -amountCents, -amountCents / 100]);
      const cashTransfer = await client.query<{ id: string }>(`
        INSERT INTO account_transfers (transfer_date, from_account_id, to_account_id, amount_cents, transfer_kind)
        VALUES ($1::date, $2, $3, $4, 'investment_withdrawal')
        RETURNING id
      `, [draft.date, fromAccountId, wealthsimpleId, amountCents]);
      await client.query(`
        INSERT INTO investment_cash_transfers
          (source_activity_id, transfer_date, from_account_code, destination_kind, destination_account_code,
           realization_kind, inference_method, amount_cents, affects_cash_balance, source, cash_transfer_id)
        VALUES ($1, $2::date, $3, 'WEALTHSIMPLE', 'WEALTHSIMPLE', $4, 'manual', $5, TRUE, 'manual', $6)
      `, [activity.rows[0].id, draft.date, draft.account, draft.realizationKind, amountCents, cashTransfer.rows[0].id]);
      await client.query("COMMIT");
      return postgresFormsService.getSnapshot();
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};
