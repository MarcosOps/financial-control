import type { DividendAccountCode, DividendAccountOption, DividendDraft, DividendEntry, DividendReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

const accounts: DividendAccountOption[] = [
  { value: "TFSA", label: "TFSA (Wealthsimple)" },
  { value: "RRSP_WEALTHSIMPLE", label: "RRSP (Wealthsimple)" },
  { value: "NON_REGISTERED", label: "Non-registered (Wealthsimple)" },
];

type DividendRow = {
  id: string;
  received_date: string;
  account_code: DividendAccountCode;
  symbol: string;
  security_name: string | null;
  amount_cents: string;
  source: "manual" | "wealthsimple_import";
};

function amount(cents: string) {
  return Number(cents) / 100;
}

function entry(row: DividendRow): DividendEntry {
  return {
    id: row.id,
    date: row.received_date,
    account: row.account_code,
    symbol: row.symbol,
    securityName: row.security_name ?? undefined,
    amount: amount(row.amount_cents),
    source: row.source,
  };
}

function cents(value: number) {
  return Math.round(value * 100);
}

function validDraft(draft: DividendDraft) {
  return /^\d{4}-\d{2}-\d{2}$/.test(draft.date)
    && accounts.some((account) => account.value === draft.account)
    && /^[A-Z0-9._-]+$/.test(draft.symbol)
    && Number.isFinite(draft.amount)
    && cents(draft.amount) > 0;
}

export const postgresDividendsService = {
  async getReport(): Promise<DividendReport> {
    const result = await getPostgres().query<DividendRow>(`
      SELECT id, received_date::text, account_code, symbol, security_name, amount_cents, source
      FROM investment_dividends
      WHERE status = 'active'
      ORDER BY received_date DESC, created_at DESC
    `);
    return { accounts, entries: result.rows.map(entry) };
  },

  async create(draft: DividendDraft): Promise<DividendEntry> {
    const normalized: DividendDraft = { ...draft, symbol: draft.symbol.trim().toUpperCase() };
    if (!validDraft(normalized)) {
      throw new Error("Enter a valid received date, Wealthsimple account, symbol and positive amount.");
    }
    const result = await getPostgres().query<DividendRow>(`
      INSERT INTO investment_dividends
        (received_date, account_code, symbol, amount_cents, source)
      VALUES ($1::date, $2, $3, $4, 'manual')
      RETURNING id, received_date::text, account_code, symbol, security_name, amount_cents, source
    `, [normalized.date, normalized.account, normalized.symbol, cents(normalized.amount)]);
    return entry(result.rows[0]);
  },

  async correct(id: string, draft: DividendDraft): Promise<DividendEntry> {
    const normalized: DividendDraft = { ...draft, symbol: draft.symbol.trim().toUpperCase() };
    if (!validDraft(normalized)) {
      throw new Error("Enter a valid received date, Wealthsimple account, symbol and positive amount.");
    }
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const original = await client.query<{ id: string }>(`
        UPDATE investment_dividends
        SET status = 'voided', voided_at = NOW()
        WHERE id = $1 AND status = 'active'
        RETURNING id
      `, [id]);
      if (!original.rowCount) throw new Error("Dividend entry was not found or was already corrected.");
      const replacement = await client.query<DividendRow>(`
        INSERT INTO investment_dividends
          (received_date, account_code, symbol, amount_cents, source, supersedes_dividend_id)
        VALUES ($1::date, $2, $3, $4, 'manual', $5)
        RETURNING id, received_date::text, account_code, symbol, security_name, amount_cents, source
      `, [normalized.date, normalized.account, normalized.symbol, cents(normalized.amount), id]);
      await client.query("COMMIT");
      return entry(replacement.rows[0]);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async void(id: string): Promise<void> {
    const result = await getPostgres().query(`
      UPDATE investment_dividends
      SET status = 'voided', voided_at = NOW()
      WHERE id = $1 AND status = 'active'
    `, [id]);
    if (!result.rowCount) throw new Error("Dividend entry was not found or was already deleted.");
  },
};
