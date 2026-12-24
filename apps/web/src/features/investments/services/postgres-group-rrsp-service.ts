import type { GroupRrspEntry, GroupRrspReport, GroupRrspSummary, GroupRrspUpdateDraft } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type EntryRow = {
  id: string;
  entry_date: string;
  total_purchased_cents: string;
  investment_return_cents: string;
  source: "manual" | "excel_retirement_import";
};

function cents(value: number) {
  return Math.round(value * 100);
}

function money(value: string) {
  return Number(value) / 100;
}

function validDraft(draft: GroupRrspUpdateDraft) {
  return /^\d{4}-\d{2}-\d{2}$/.test(draft.date)
    && Number.isFinite(draft.totalPurchased)
    && Number.isFinite(draft.investmentReturn)
    && draft.totalPurchased >= 0
    && (cents(draft.totalPurchased) !== 0 || cents(draft.investmentReturn) !== 0);
}

function entry(row: EntryRow): GroupRrspEntry {
  const totalPurchased = money(row.total_purchased_cents);
  const investmentReturn = money(row.investment_return_cents);
  return { id: row.id, date: row.entry_date, totalPurchased, investmentReturn, accountValue: totalPurchased + investmentReturn, source: row.source };
}

export const postgresGroupRrspService = {
  async getReport(): Promise<GroupRrspReport> {
    const result = await getPostgres().query<EntryRow>(`
      SELECT id, entry_date::text, total_purchased_cents, investment_return_cents, source
      FROM group_rrsp_entries
      WHERE status = 'active'
      ORDER BY entry_date DESC, created_at DESC
    `);
    const entries = result.rows.map(entry);
    const totalPurchased = entries.reduce((total, item) => total + item.totalPurchased, 0);
    const investmentReturn = entries.reduce((total, item) => total + item.investmentReturn, 0);
    const summary: GroupRrspSummary = {
      accountValue: entries.reduce((total, item) => total + item.accountValue, 0),
      totalPurchased,
      investmentReturn,
      investmentReturnPercent: totalPurchased === 0 ? 0 : investmentReturn / totalPurchased,
    };
    return { summary, entries };
  },

  async createUpdate(draft: GroupRrspUpdateDraft): Promise<GroupRrspReport> {
    if (!validDraft(draft)) throw new Error("Enter a valid date, a non-negative total purchased amount and a return or loss.");
    await getPostgres().query(`
      INSERT INTO group_rrsp_entries (entry_date, total_purchased_cents, investment_return_cents, source)
      VALUES ($1::date, $2, $3, 'manual')
    `, [draft.date, cents(draft.totalPurchased), cents(draft.investmentReturn)]);
    return postgresGroupRrspService.getReport();
  },

  async correct(id: string, draft: GroupRrspUpdateDraft): Promise<GroupRrspReport> {
    if (!validDraft(draft)) throw new Error("Enter a valid date, a non-negative total purchased amount and a return or loss.");
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const original = await client.query<{ id: string }>(`
        UPDATE group_rrsp_entries SET status = 'voided', voided_at = NOW()
        WHERE id = $1 AND status = 'active' RETURNING id
      `, [id]);
      if (!original.rowCount) throw new Error("Group RRSP entry was not found or was already changed.");
      await client.query(`
        INSERT INTO group_rrsp_entries
          (entry_date, total_purchased_cents, investment_return_cents, source, supersedes_entry_id)
        VALUES ($1::date, $2, $3, 'manual', $4)
      `, [draft.date, cents(draft.totalPurchased), cents(draft.investmentReturn), id]);
      await client.query("COMMIT");
      return postgresGroupRrspService.getReport();
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async void(id: string): Promise<void> {
    const result = await getPostgres().query(`
      UPDATE group_rrsp_entries SET status = 'voided', voided_at = NOW()
      WHERE id = $1 AND status = 'active'
    `, [id]);
    if (!result.rowCount) throw new Error("Group RRSP entry was not found or was already deleted.");
  },
};
