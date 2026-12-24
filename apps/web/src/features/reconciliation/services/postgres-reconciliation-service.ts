import type {
  ReconciliationBatch,
  ReconciliationCandidate,
  ReconciliationLine,
} from "@financial/contracts";
import type { ImportedCardLine } from "@/features/reconciliation/domain/card-csv";
import { getPostgres } from "@/lib/postgres";

type ImportRow = { id: string; filename: string; payment_source: string; created_at: string };
type LineRow = {
  id: string; line_number: number; transaction_date: string | null; post_date: string | null;
  transaction_type: string | null; details: string; amount_cents: string; currency: string | null;
  matched_id: string | null; matched_date: string | null; matched_category: string | null;
  matched_subcategory: string | null; matched_amount_cents: string | null;
};
type CandidateRow = {
  line_id: string; id: string; entry_date: string; category: string; subcategory: string; amount_cents: string;
};
type OtherSourceRow = { line_id: string; payment_source: string | null };
type PendingMatchRow = { line_id: string; amount_cents: string; card_account_id: string };

function amount(cents: string | number | null) {
  return Number(cents ?? 0) / 100;
}

function candidate(row: CandidateRow): ReconciliationCandidate {
  return {
    id: row.id,
    date: row.entry_date,
    category: row.category,
    subcategory: row.subcategory,
    amount: amount(row.amount_cents),
  };
}

async function batchById(id: string): Promise<ReconciliationBatch> {
  const postgres = getPostgres();
  const imported = await postgres.query<ImportRow>(
    `SELECT id, filename, payment_source, created_at::text FROM reconciliation_imports WHERE id = $1`, [id],
  );
  const batch = imported.rows[0];
  if (!batch) throw new Error("Reconciliation import was not found.");
  const [linesResult, candidatesResult, otherSourceResult, summaryResult] = await Promise.all([
    postgres.query<LineRow>(`
      SELECT line.id, line.line_number, line.transaction_date::text, line.post_date::text,
        line.transaction_type, line.details, line.amount_cents, line.currency,
        matched.id AS matched_id, matched.entry_date::text AS matched_date,
        parent.label AS matched_category, category.label AS matched_subcategory,
        matched.amount_cents AS matched_amount_cents
      FROM reconciliation_lines line
      LEFT JOIN transactions matched ON matched.id = line.transaction_id
      LEFT JOIN categories category ON category.id = matched.category_id
      LEFT JOIN parent_categories parent ON parent.id = category.parent_category_id
      WHERE line.import_id = $1 ORDER BY line.line_number
    `, [id]),
    postgres.query<CandidateRow>(`
      SELECT line.id AS line_id, entry.id, entry.entry_date::text,
        parent.label AS category, category.label AS subcategory, entry.amount_cents
      FROM reconciliation_lines line
      JOIN reconciliation_imports imported ON imported.id = line.import_id
      JOIN transactions entry ON entry.entry_kind = 'expense'
        AND entry.status = 'active'
        AND entry.legacy_paid = FALSE
        AND entry.payment_source = imported.payment_source
        AND entry.amount_cents = line.amount_cents
      JOIN categories category ON category.id = entry.category_id
      JOIN parent_categories parent ON parent.id = category.parent_category_id
      LEFT JOIN reconciliation_lines used ON used.transaction_id = entry.id
      WHERE line.import_id = $1 AND line.transaction_id IS NULL AND used.id IS NULL
      ORDER BY line.id, ABS(entry.entry_date - COALESCE(line.post_date, line.transaction_date)) ASC,
        entry.entry_date DESC, entry.id
    `, [id]),
    postgres.query<OtherSourceRow>(`
      SELECT line.id AS line_id, entry.payment_source
      FROM reconciliation_lines line
      JOIN reconciliation_imports imported ON imported.id = line.import_id
      JOIN transactions entry ON entry.entry_kind = 'expense'
        AND entry.status = 'active'
        AND entry.amount_cents = line.amount_cents
        AND entry.payment_source IS DISTINCT FROM imported.payment_source
      LEFT JOIN reconciliation_lines used ON used.transaction_id = entry.id
      WHERE line.import_id = $1 AND line.transaction_id IS NULL AND used.id IS NULL
      ORDER BY line.id, entry.payment_source
    `, [id]),
    postgres.query<{ imported_total: string; reconciled_total: string; reconciled_count: string }>(`
      SELECT COALESCE(SUM(amount_cents), 0) AS imported_total,
        COALESCE(SUM(amount_cents) FILTER (WHERE transaction_id IS NOT NULL), 0) AS reconciled_total,
        COUNT(*) FILTER (WHERE transaction_id IS NOT NULL) AS reconciled_count
      FROM reconciliation_lines WHERE import_id = $1
    `, [id]),
  ]);
  const candidates = new Map<string, ReconciliationCandidate[]>();
  for (const row of candidatesResult.rows) {
    candidates.set(row.line_id, [...(candidates.get(row.line_id) ?? []), candidate(row)]);
  }
  const otherSources = new Map<string, string[]>();
  for (const row of otherSourceResult.rows) {
    const values = otherSources.get(row.line_id) ?? [];
    const source = row.payment_source ?? "Unknown";
    if (!values.includes(source)) values.push(source);
    otherSources.set(row.line_id, values);
  }
  const lines: ReconciliationLine[] = linesResult.rows.map((line) => ({
    id: line.id,
    lineNumber: line.line_number,
    transactionDate: line.transaction_date,
    postDate: line.post_date,
    type: line.transaction_type,
    details: line.details,
    amount: amount(line.amount_cents),
    currency: line.currency,
    matchedEntry: line.matched_id ? {
      id: line.matched_id,
      date: line.matched_date ?? "",
      category: line.matched_category ?? "",
      subcategory: line.matched_subcategory ?? "",
      amount: amount(line.matched_amount_cents),
    } : undefined,
    candidates: candidates.get(line.id) ?? [],
    otherSourceMatches: otherSources.get(line.id) ?? [],
  }));
  const summary = summaryResult.rows[0];
  return {
    id: batch.id,
    filename: batch.filename,
    source: batch.payment_source,
    importedAt: batch.created_at,
    importedTotal: amount(summary?.imported_total),
    reconciledCount: Number(summary?.reconciled_count ?? 0),
    reconciledTotal: amount(summary?.reconciled_total),
    lines,
  };
}

export const postgresReconciliationService = {
  getBatch: batchById,

  async importCsv(filename: string, source: string, lines: ImportedCardLine[]) {
    if (!source.trim()) throw new Error("Choose a payment source before importing.");
    if (!lines.length) throw new Error("CSV has no transaction rows.");
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      await client.query(`
        UPDATE reconciliation_imports
        SET status = 'closed', closed_at = NOW()
        WHERE payment_source = $1 AND status = 'active'
      `, [source]);
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO reconciliation_imports (filename, payment_source) VALUES ($1, $2) RETURNING id`,
        [filename || "card-export.csv", source],
      );
      const batchId = inserted.rows[0]?.id;
      if (!batchId) throw new Error("Could not create reconciliation import.");
      for (const line of lines) {
        await client.query(`
          INSERT INTO reconciliation_lines
            (import_id, line_number, transaction_date, post_date, transaction_type, details, amount_cents, currency)
          VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8)
        `, [batchId, line.lineNumber, line.transactionDate, line.postDate, line.type, line.details, line.amountCents, line.currency]);
      }
      await client.query("COMMIT");
      return batchById(batchId);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async latest(source: string) {
    const result = await getPostgres().query<{ id: string }>(`
      SELECT id FROM reconciliation_imports
      WHERE payment_source = $1 AND status = 'active'
      ORDER BY created_at DESC LIMIT 1
    `, [source]);
    return result.rows[0] ? batchById(result.rows[0].id) : null;
  },

  async closeImport(batchId: string) {
    const result = await getPostgres().query(`
      UPDATE reconciliation_imports
      SET status = 'closed', closed_at = NOW()
      WHERE id = $1 AND status = 'active'
      RETURNING id
    `, [batchId]);
    if (!result.rowCount) throw new Error("Active reconciliation import was not found.");
  },

  async applyMatches(batchId: string, matches: Array<{ lineId: string; transactionId: string }>) {
    if (!matches.length) throw new Error("Select at least one suggested match.");
    if (new Set(matches.map((match) => match.lineId)).size !== matches.length ||
      new Set(matches.map((match) => match.transactionId)).size !== matches.length) {
      throw new Error("A CSV line and a ledger entry can be matched only once.");
    }
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const wealthsimple = await client.query<{ id: string }>(`
        SELECT id FROM accounts WHERE code = 'WEALTHSIMPLE' AND active = TRUE FOR UPDATE
      `);
      const wealthsimpleId = wealthsimple.rows[0]?.id;
      if (!wealthsimpleId) throw new Error("Wealthsimple cash account was not found.");

      const pending: Array<PendingMatchRow & { transactionId: string }> = [];
      for (const match of matches) {
        const selected = await client.query<PendingMatchRow>(`
          SELECT line.id AS line_id, line.amount_cents, entry.account_id AS card_account_id
          FROM reconciliation_lines line
          JOIN reconciliation_imports imported ON imported.id = line.import_id
          JOIN transactions entry ON entry.id = $3
          WHERE line.id = $1 AND line.import_id = $2 AND line.import_id = imported.id
            AND line.transaction_id IS NULL
            AND entry.entry_kind = 'expense'
            AND entry.status = 'active'
            AND entry.legacy_paid = FALSE
            AND entry.payment_source = imported.payment_source
            AND entry.amount_cents = line.amount_cents
            AND NOT EXISTS (
              SELECT 1 FROM reconciliation_lines used
              WHERE used.transaction_id = entry.id
            )
          FOR UPDATE OF line, entry
        `, [match.lineId, batchId, match.transactionId]);
        const row = selected.rows[0];
        if (!row) throw new Error("One selected entry is no longer available for reconciliation.");
        pending.push({ ...row, transactionId: match.transactionId });
      }
      const totalToSettle = pending.reduce((total, row) => total + Number(row.amount_cents), 0);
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
      `, [wealthsimpleId]);
      const balance = Number(available.rows[0]?.calculated_cents ?? 0);
      if (balance < totalToSettle) {
        throw new Error(`Wealthsimple calculated balance is insufficient. Available: $${(balance / 100).toFixed(2)}; selected: $${(totalToSettle / 100).toFixed(2)}.`);
      }

      for (const row of pending) {
        await client.query(`
          UPDATE reconciliation_lines
          SET transaction_id = $2, reconciled_at = NOW()
          WHERE id = $1 AND transaction_id IS NULL
        `, [row.line_id, row.transactionId]);
        const cents = Math.abs(Number(row.amount_cents));
        await client.query(`
          INSERT INTO account_transfers
            (from_account_id, to_account_id, amount_cents, transfer_kind, reconciliation_line_id)
          VALUES ($1, $2, $3, 'reconciliation_payment', $4)
        `, Number(row.amount_cents) > 0
          ? [wealthsimpleId, row.card_account_id, cents, row.line_id]
          : [row.card_account_id, wealthsimpleId, cents, row.line_id]);
      }
      await client.query("COMMIT");
      return batchById(batchId);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};
