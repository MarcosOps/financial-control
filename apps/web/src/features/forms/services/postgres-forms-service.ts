import type {
  BalanceKind,
  ExpenseDraft,
  FormsSnapshot,
  IncomeDraft,
  LedgerEntry,
  PaymentSource,
} from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

const accountCodeBySource: Record<string, string> = {
  CASH: "WEALTHSIMPLE",
  RBC: "RBC_CARD",
  BMO: "BMO_CARD",
  WS_VISA: "WS_VISA_CARD",
};

const cashAccountCodeByName: Record<string, string> = {
  Cash: "CASH",
  RBC: "RBC_CASH",
  Wealthsimple: "WEALTHSIMPLE",
  Simple: "SIMPLE",
};
const cardAccountCodeByName: Record<string, string> = {
  RBC: "RBC_CARD",
  BMO: "BMO_CARD",
  "WS VISA": "WS_VISA_CARD",
};

type BalanceRow = {
  code: string;
  name: string;
  account_kind: "cash" | "credit_card";
  actual_cents: string;
  calculated_cents: string;
  credit_limit_cents: string | null;
  closed_statement_cents: string | null;
};
type EntryRow = {
  id: string;
  entry_kind: "expense" | "income";
  entry_date: string;
  category_label: string;
  subcategory_label: string;
  amount_cents: string;
  payment_source: string | null;
};

function cents(amount: number) {
  return Number((amount * 100).toFixed(0));
}

function amount(centsValue: string | number | null) {
  return Number(centsValue ?? 0) / 100;
}

function requireBalance(rows: Map<string, BalanceRow>, code: string) {
  const row = rows.get(code);
  if (!row) throw new Error(`Account configuration ${code} was not found.`);
  return row;
}

async function snapshot(): Promise<FormsSnapshot> {
  const postgres = getPostgres();
  const [balancesResult, entriesResult] = await Promise.all([
    postgres.query<BalanceRow>(`
      WITH latest_opening AS (
        SELECT DISTINCT ON (account_id) account_id, calculated_cents
        FROM opening_balances
        ORDER BY account_id, as_of_date DESC
      ), latest_check AS (
        SELECT DISTINCT ON (account_id) account_id, actual_cents
        FROM balance_checks
        ORDER BY account_id, checked_at DESC
      ), latest_statement AS (
        SELECT DISTINCT ON (account_id) account_id, closed_balance_cents
        FROM card_statements
        ORDER BY account_id, closed_at DESC
      ), transaction_effect AS (
        SELECT t.account_id, SUM(
          CASE WHEN t.entry_kind = 'income' THEN t.amount_cents
               WHEN a.account_kind = 'cash' THEN -t.amount_cents
               ELSE t.amount_cents END
        ) AS cents
        FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.status = 'active' GROUP BY t.account_id
      ), transfer_effect AS (
        SELECT account_id, SUM(cents) AS cents FROM (
          SELECT transfer.from_account_id AS account_id,
            CASE WHEN source.account_kind = 'cash' THEN -transfer.amount_cents ELSE transfer.amount_cents END AS cents
          FROM account_transfers transfer JOIN accounts source ON source.id = transfer.from_account_id
          WHERE transfer.status = 'active'
          UNION ALL
          SELECT transfer.to_account_id AS account_id,
            CASE WHEN destination.account_kind = 'cash' THEN transfer.amount_cents ELSE -transfer.amount_cents END AS cents
          FROM account_transfers transfer JOIN accounts destination ON destination.id = transfer.to_account_id
          WHERE transfer.status = 'active'
        ) effects GROUP BY account_id
      )
      SELECT a.code, a.name, a.account_kind, a.credit_limit_cents, statement.closed_balance_cents AS closed_statement_cents,
        COALESCE(c.actual_cents, o.calculated_cents, 0) AS actual_cents,
        COALESCE(o.calculated_cents, 0) + COALESCE(transaction_effect.cents, 0)
          + COALESCE(transfer_effect.cents, 0) AS calculated_cents
      FROM accounts a
      LEFT JOIN latest_opening o ON o.account_id = a.id
      LEFT JOIN latest_check c ON c.account_id = a.id
      LEFT JOIN latest_statement statement ON statement.account_id = a.id
      LEFT JOIN transaction_effect ON transaction_effect.account_id = a.id
      LEFT JOIN transfer_effect ON transfer_effect.account_id = a.id
      WHERE a.active = TRUE
    `),
    postgres.query<EntryRow>(`
      SELECT t.id, t.entry_kind, t.entry_date::text,
        parent.label AS category_label,
        subcategory.label AS subcategory_label,
        t.amount_cents, t.payment_source
      FROM transactions t
      JOIN categories subcategory ON subcategory.id = t.category_id
      JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
      WHERE t.status = 'active'
      ORDER BY t.created_at DESC LIMIT 12
    `),
  ]);
  const balances = new Map(balancesResult.rows.map((row) => [row.code, row]));
  const cashCodes = ["CASH", "RBC_CASH", "WEALTHSIMPLE", "SIMPLE"];
  const cardCodes = ["RBC_CARD", "BMO_CARD", "WS_VISA_CARD"];
  return {
    cashBalances: cashCodes.map((code) => {
      const row = requireBalance(balances, code);
      return {
        name: row.name,
        actual: amount(row.actual_cents),
        calculated: amount(row.calculated_cents),
      };
    }),
    cardBalances: cardCodes.map((code) => {
      const row = requireBalance(balances, code);
      return {
        name: row.name,
        actual: amount(row.actual_cents),
        calculated: amount(row.calculated_cents),
        limit: amount(row.credit_limit_cents),
        closedStatement: row.closed_statement_cents === null
          ? null
          : amount(row.closed_statement_cents),
      };
    }),
    recentEntries: entriesResult.rows.map((row) => ({
      id: row.id,
      kind: row.entry_kind,
      date: row.entry_date,
        category: row.entry_kind === "income"
          ? row.subcategory_label
          : row.category_label,
        subcategory: row.entry_kind === "expense"
          ? row.subcategory_label
          : undefined,
      amount: amount(row.amount_cents),
      source: row.payment_source ?? undefined,
    })),
  };
}

async function addTransaction(
  kind: "expense" | "income",
  draft: ExpenseDraft | IncomeDraft,
): Promise<LedgerEntry> {
  const postgres = getPostgres();
  const paymentSource = kind === "expense"
    ? (draft as ExpenseDraft).source
    : null;
  const accountCode = kind === "income"
    ? "WEALTHSIMPLE"
    : accountCodeBySource[paymentSource as PaymentSource];
  if (!accountCode) {
    throw new Error("Payment source is not mapped to an account.");
  }
  const result = await postgres.query<EntryRow>(
    `
    INSERT INTO transactions (entry_kind, entry_date, account_id, category_id, payment_source, amount_cents)
    SELECT $1, $2::date, a.id, c.id, $3, $4
    FROM accounts a CROSS JOIN categories c
    WHERE a.code = $5 AND c.category_kind = $1 AND c.label = $6 AND c.active = TRUE
    RETURNING id, entry_kind, entry_date::text,
      (SELECT parent.label FROM parent_categories parent
       JOIN categories subcategory ON subcategory.parent_category_id = parent.id
       WHERE subcategory.id = category_id) AS category_label,
      (SELECT label FROM categories WHERE id = category_id) AS subcategory_label,
      amount_cents, payment_source
  `,
    [
      kind,
      draft.date,
      paymentSource,
      cents(draft.amount),
      accountCode,
      kind === "income"
        ? (draft as IncomeDraft).category
        : (draft as ExpenseDraft).subcategory,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Account or category was not found in PostgreSQL.");
  return {
    id: row.id,
    kind: row.entry_kind,
    date: row.entry_date,
    category: row.entry_kind === "income"
      ? row.subcategory_label
      : row.category_label,
    subcategory: row.entry_kind === "expense"
      ? row.subcategory_label
      : undefined,
    amount: amount(row.amount_cents),
    source: row.payment_source ?? undefined,
  };
}

export const postgresFormsService = {
  getSnapshot: snapshot,
  addExpense: (draft: ExpenseDraft) => addTransaction("expense", draft),
  addIncome: (draft: IncomeDraft) => addTransaction("income", draft),
  async updateActualBalance(kind: BalanceKind, name: string, actual: number) {
    const postgres = getPostgres();
    const accountCode = kind === "cash"
      ? cashAccountCodeByName[name]
      : cardAccountCodeByName[name];
    if (!accountCode) throw new Error("Balance account was not found.");
    const result = await postgres.query(
      `
      INSERT INTO balance_checks (account_id, actual_cents)
      SELECT id, $1 FROM accounts WHERE code = $2
      RETURNING id
    `,
      [cents(actual), accountCode],
    );
    if (!result.rowCount) throw new Error("Balance account was not found.");
    return snapshot();
  },
  async updateClosedStatement(name: string, closedStatement: number) {
    const accountCode = cardAccountCodeByName[name];
    if (!accountCode) throw new Error("Credit card account was not found.");
    const result = await getPostgres().query(
      `
      INSERT INTO card_statements (account_id, closed_balance_cents)
      SELECT id, $1 FROM accounts WHERE code = $2 AND account_kind = 'credit_card'
      RETURNING id
    `,
      [cents(closedStatement), accountCode],
    );
    if (!result.rowCount) throw new Error("Credit card account was not found.");
    return snapshot();
  },
};
