import type { BudgetCategoryRow, BudgetReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type CategoryRow = {
  category: string;
  target_cents: string | null;
  actual_cents: string;
  entry_count: string;
};
type IncomeRow = { income_cents: string };

function amount(cents: string | null | undefined) {
  return cents === null || cents === undefined ? null : Number(cents) / 100;
}

function category(row: CategoryRow): BudgetCategoryRow {
  const target = amount(row.target_cents);
  const actual = Number(row.actual_cents) / 100;
  return {
    category: row.category,
    target,
    actual,
    remaining: target === null ? null : target - actual,
    usedPercent: target === null ? null : (actual / target) * 100,
    count: Number(row.entry_count),
  };
}

function monthStart(month: string) {
  return `${month}-01`;
}

async function getBudgetReport(month: string): Promise<BudgetReport> {
  const [rows, incomeResult] = await Promise.all([
    getPostgres().query<CategoryRow>(`
      SELECT parent.label AS category, COALESCE(monthly.amount_cents, annual.amount_cents) AS target_cents,
        COALESCE(SUM(entry.amount_cents), 0) AS actual_cents,
        COUNT(entry.id) AS entry_count
      FROM parent_categories parent
      LEFT JOIN annual_budget_targets annual ON annual.parent_category_id = parent.id
        AND annual.budget_year = EXTRACT(YEAR FROM $1::date)::integer
      LEFT JOIN monthly_budgets monthly ON monthly.parent_category_id = parent.id
        AND monthly.budget_month = $1::date
      LEFT JOIN categories subcategory ON subcategory.parent_category_id = parent.id
      LEFT JOIN report_transactions entry ON entry.category_id = subcategory.id
        AND entry.entry_kind = 'expense'
        AND entry.entry_date >= $1::date AND entry.entry_date < ($1::date + INTERVAL '1 month')
      WHERE parent.category_kind = 'expense' AND parent.active = TRUE
      GROUP BY parent.id, parent.label, monthly.amount_cents, annual.amount_cents
      ORDER BY parent.label
    `, [monthStart(month)]),
    getPostgres().query<IncomeRow>(`
      SELECT COALESCE(SUM(amount_cents), 0) AS income_cents
      FROM report_transactions
      WHERE entry_kind = 'income'
        AND entry_date >= $1::date AND entry_date < ($1::date + INTERVAL '1 month')
    `, [monthStart(month)]),
  ]);
  const categories = rows.rows.map(category);
  const income = Number(incomeResult.rows[0]?.income_cents ?? 0) / 100;
  const expenseTotal = categories.reduce((total, item) => total + item.actual, 0);
  const targetTotal = categories.reduce((total, item) => total + (item.target ?? 0), 0);
  const targetedActual = categories.reduce((total, item) => total + (item.target === null ? 0 : item.actual), 0);
  const unbudgetedActual = categories.reduce((total, item) => total + (item.target === null ? item.actual : 0), 0);
  return { month, income, expenseTotal, net: income - expenseTotal, targetTotal, targetedActual, remainingTotal: targetTotal - targetedActual, unbudgetedActual, categories };
}

export const postgresBudgetReportService = {
  getReport: getBudgetReport,
  async saveAnnualTarget(year: number, categoryLabel: string, amountValue: number): Promise<void> {
    const amountCents = Math.round(amountValue * 100);
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const category = await client.query<{ id: string }>(`
        SELECT id FROM parent_categories
        WHERE category_kind = 'expense' AND active = TRUE AND label = $1
        FOR UPDATE
      `, [categoryLabel]);
      const parentCategoryId = category.rows[0]?.id;
      if (!parentCategoryId) throw new Error("Active expense category was not found.");
      if (amountCents === 0) {
        await client.query(`DELETE FROM annual_budget_targets WHERE parent_category_id = $1 AND budget_year = $2`, [parentCategoryId, year]);
      } else {
        await client.query(`
          INSERT INTO annual_budget_targets (parent_category_id, budget_year, amount_cents)
          VALUES ($1, $2, $3)
          ON CONFLICT (parent_category_id, budget_year)
          DO UPDATE SET amount_cents = EXCLUDED.amount_cents, updated_at = NOW()
        `, [parentCategoryId, year, amountCents]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};
