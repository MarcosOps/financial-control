import type {
  ExpenseDraft,
  IncomeDraft,
  LedgerEntry,
  LedgerFilters,
  LedgerPageData,
} from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

const accountCodeBySource: Record<string, string> = {
  CASH: "WEALTHSIMPLE",
  RBC: "RBC_CARD",
  BMO: "BMO_CARD",
  WS_VISA: "WS_VISA_CARD",
};

type LedgerRow = {
  id: string;
  entry_date: string;
  category: string;
  subcategory: string | null;
  amount_cents: string;
  payment_source: string | null;
  entry_count: string;
  total_cents: string;
  reconciled: boolean;
};

function amount(centsValue: string) {
  return Number(centsValue) / 100;
}

export const postgresLedgerService = {
  async expenses(filters: LedgerFilters): Promise<LedgerPageData> {
    const result = await getPostgres().query<LedgerRow>(
      `
      SELECT t.id, t.entry_date::text,
        parent.label AS category,
        subcategory.label AS subcategory,
        t.amount_cents, t.payment_source,
        (t.legacy_paid OR EXISTS (
          SELECT 1 FROM reconciliation_lines reconciliation WHERE reconciliation.transaction_id = t.id
        )) AS reconciled,
        COUNT(*) OVER() AS entry_count,
        COALESCE(SUM(t.amount_cents) OVER(), 0) AS total_cents
      FROM transactions AS t
      JOIN categories AS subcategory ON subcategory.id = t.category_id
      JOIN parent_categories AS parent ON parent.id = subcategory.parent_category_id
      WHERE t.entry_kind = 'expense'
        AND t.status = 'active'
        AND ($1::date IS NULL OR t.entry_date >= $1::date)
        AND ($2::date IS NULL OR t.entry_date <= $2::date)
        AND ($3::text IS NULL OR parent.label = $3)
        AND ($4::text IS NULL OR subcategory.label = $4)
        AND ($5::text IS NULL OR t.payment_source = $5)
        AND (
          $6::text IS NULL
          OR ($6 = 'pg' AND (t.legacy_paid OR EXISTS (
            SELECT 1 FROM reconciliation_lines reconciliation WHERE reconciliation.transaction_id = t.id
          )))
          OR ($6 = 'not_pg' AND NOT (t.legacy_paid OR EXISTS (
            SELECT 1 FROM reconciliation_lines reconciliation WHERE reconciliation.transaction_id = t.id
          )))
        )
        AND ($7::bigint IS NULL OR t.amount_cents >= $7::bigint)
        AND ($8::bigint IS NULL OR t.amount_cents <= $8::bigint)
      ORDER BY t.entry_date DESC, t.created_at DESC
      LIMIT 500
    `,
      [
        filters.from ?? null,
        filters.to ?? null,
        filters.category ?? null,
        filters.subcategory ?? null,
        filters.source ?? null,
        filters.paid ?? null,
        filters.minAmount === undefined ? null : Math.round(filters.minAmount * 100),
        filters.maxAmount === undefined ? null : Math.round(filters.maxAmount * 100),
      ],
    );
    return ledgerPage(result.rows, "expense");
  },

  async income(filters: LedgerFilters): Promise<LedgerPageData> {
    const result = await getPostgres().query<LedgerRow>(
      `
      SELECT t.id, t.entry_date::text,
        category.label AS category,
        NULL::text AS subcategory,
        t.amount_cents, NULL::text AS payment_source,
        FALSE AS reconciled,
        COUNT(*) OVER() AS entry_count,
        COALESCE(SUM(t.amount_cents) OVER(), 0) AS total_cents
      FROM transactions AS t
      JOIN categories AS category ON category.id = t.category_id
      WHERE t.entry_kind = 'income'
        AND t.status = 'active'
        AND ($1::date IS NULL OR t.entry_date >= $1::date)
        AND ($2::date IS NULL OR t.entry_date <= $2::date)
        AND ($3::text IS NULL OR category.label = $3)
        AND ($4::bigint IS NULL OR t.amount_cents >= $4::bigint)
        AND ($5::bigint IS NULL OR t.amount_cents <= $5::bigint)
      ORDER BY t.entry_date DESC, t.created_at DESC
      LIMIT 500
    `,
      [filters.from ?? null, filters.to ?? null, filters.category ?? null, filters.minAmount === undefined ? null : Math.round(filters.minAmount * 100), filters.maxAmount === undefined ? null : Math.round(filters.maxAmount * 100)],
    );
    return ledgerPage(result.rows, "income");
  },

  async voidEntry(id: string) {
    const result = await getPostgres().query(
      `
      UPDATE transactions
      SET status = 'voided', voided_at = NOW(), void_reason = 'Voided in ledger'
      WHERE id = $1 AND status = 'active'
      RETURNING id
    `,
      [id],
    );
    if (!result.rowCount) throw new Error("Active transaction was not found.");
  },

  async correctExpense(id: string, draft: ExpenseDraft) {
    return correctEntry(id, "expense", draft);
  },

  async correctIncome(id: string, draft: IncomeDraft) {
    return correctEntry(id, "income", draft);
  },
};

async function correctEntry(
  id: string,
  kind: "expense" | "income",
  draft: ExpenseDraft | IncomeDraft,
) {
  const client = await getPostgres().connect();
  try {
    await client.query("BEGIN");
    const original = await client.query<{ entry_kind: string }>(
      `SELECT entry_kind FROM transactions WHERE id = $1 AND status = 'active' FOR UPDATE`,
      [id],
    );
    if (!original.rowCount) throw new Error("Active transaction was not found.");
    if (original.rows[0].entry_kind !== kind) throw new Error("Transaction type cannot be changed.");

    const paymentSource = kind === "expense" ? (draft as ExpenseDraft).source : null;
    const accountCode = kind === "income" ? "WEALTHSIMPLE" : accountCodeBySource[paymentSource as string];
    const category = kind === "income"
      ? (draft as IncomeDraft).category
      : (draft as ExpenseDraft).subcategory;
    if (!accountCode) throw new Error("Payment source is not mapped to an account.");

    const replacement = await client.query<{ id: string }>(
      `
      INSERT INTO transactions (entry_kind, entry_date, account_id, category_id, payment_source, amount_cents)
      SELECT $1, $2::date, account.id, category.id, $3, $4
      FROM accounts AS account CROSS JOIN categories AS category
      WHERE account.code = $5 AND category.category_kind = $1
        AND category.label = $6 AND category.active = TRUE
      RETURNING id
    `,
      [kind, draft.date, paymentSource, Math.round(draft.amount * 100), accountCode, category],
    );
    const replacementId = replacement.rows[0]?.id;
    if (!replacementId) throw new Error("Account or category was not found.");

    await client.query(
      `
      UPDATE transactions
      SET status = 'voided', voided_at = NOW(), void_reason = 'Corrected in ledger',
        replaced_by_transaction_id = $2
      WHERE id = $1 AND status = 'active'
    `,
      [id, replacementId],
    );
    await client.query("COMMIT");
    return replacementId;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function ledgerPage(
  rows: LedgerRow[],
  kind: "expense" | "income",
): LedgerPageData {
  if (!rows.length) return { entries: [], count: 0, total: 0 };
  return {
    entries: rows.map((row): LedgerEntry => ({
      id: row.id,
      kind,
      date: row.entry_date,
      category: row.category,
      subcategory: row.subcategory ?? undefined,
      amount: amount(row.amount_cents),
      source: row.payment_source ?? undefined,
      reconciled: row.reconciled,
    })),
    count: Number(rows[0].entry_count),
    total: amount(rows[0].total_cents),
  };
}
