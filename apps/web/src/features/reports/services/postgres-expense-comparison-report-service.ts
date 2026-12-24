import type {
  ExpenseComparisonReport,
  ExpenseComparisonRow,
  ExpenseComparisonSubcategoryRow,
  ReportPeriodSummary,
} from "@financial/contracts";
import { previousPeriod } from "@/features/reports/domain/report-period";
import { getPostgres } from "@/lib/postgres";

type SummaryRow = { total_cents: string; entry_count: string };
type ComparisonRow = {
  label: string;
  current_total_cents: string;
  previous_total_cents: string;
  current_count: string;
  previous_count: string;
};
type SubcategoryComparisonRow = ComparisonRow & { category: string };

function amount(cents: string | null | undefined) {
  return Number(cents ?? 0) / 100;
}

async function summary(from: string, to: string): Promise<ReportPeriodSummary> {
  const result = await getPostgres().query<SummaryRow>(`
    SELECT COALESCE(SUM(amount_cents), 0) AS total_cents, COUNT(*) AS entry_count
    FROM report_transactions
    WHERE entry_kind = 'expense'
      AND entry_date >= $1::date AND entry_date <= $2::date
  `, [from, to]);
  return {
    from,
    to,
    total: amount(result.rows[0]?.total_cents),
    count: Number(result.rows[0]?.entry_count ?? 0),
  };
}

function comparison(row: ComparisonRow): ExpenseComparisonRow {
  const currentTotal = amount(row.current_total_cents);
  const previousTotal = amount(row.previous_total_cents);
  return {
    label: row.label,
    currentTotal,
    previousTotal,
    difference: currentTotal - previousTotal,
    changePercent: previousTotal === 0 ? null : ((currentTotal - previousTotal) / previousTotal) * 100,
    currentCount: Number(row.current_count),
    previousCount: Number(row.previous_count),
  };
}

export const postgresExpenseComparisonReportService = {
  async getReport(from: string, to: string): Promise<ExpenseComparisonReport> {
    const previous = previousPeriod(from, to);
    if (!previous) throw new Error("A valid comparison period is required.");
    const parameters = [from, to, previous.from, previous.to];
    const [current, prior, categories, subcategories] = await Promise.all([
      summary(from, to),
      summary(previous.from, previous.to),
      getPostgres().query<ComparisonRow>(`
        SELECT parent.label,
          COALESCE(SUM(t.amount_cents) FILTER (WHERE t.entry_date >= $1::date AND t.entry_date <= $2::date), 0) AS current_total_cents,
          COALESCE(SUM(t.amount_cents) FILTER (WHERE t.entry_date >= $3::date AND t.entry_date <= $4::date), 0) AS previous_total_cents,
          COUNT(*) FILTER (WHERE t.entry_date >= $1::date AND t.entry_date <= $2::date) AS current_count,
          COUNT(*) FILTER (WHERE t.entry_date >= $3::date AND t.entry_date <= $4::date) AS previous_count
        FROM report_transactions t
        JOIN categories subcategory ON subcategory.id = t.category_id
        JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
        WHERE t.entry_kind = 'expense'
          AND t.entry_date >= $3::date AND t.entry_date <= $2::date
        GROUP BY parent.label
        ORDER BY current_total_cents DESC, previous_total_cents DESC, parent.label
      `, parameters),
      getPostgres().query<SubcategoryComparisonRow>(`
        SELECT parent.label AS category, subcategory.label,
          COALESCE(SUM(t.amount_cents) FILTER (WHERE t.entry_date >= $1::date AND t.entry_date <= $2::date), 0) AS current_total_cents,
          COALESCE(SUM(t.amount_cents) FILTER (WHERE t.entry_date >= $3::date AND t.entry_date <= $4::date), 0) AS previous_total_cents,
          COUNT(*) FILTER (WHERE t.entry_date >= $1::date AND t.entry_date <= $2::date) AS current_count,
          COUNT(*) FILTER (WHERE t.entry_date >= $3::date AND t.entry_date <= $4::date) AS previous_count
        FROM report_transactions t
        JOIN categories subcategory ON subcategory.id = t.category_id
        JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
        WHERE t.entry_kind = 'expense'
          AND t.entry_date >= $3::date AND t.entry_date <= $2::date
        GROUP BY parent.label, subcategory.label
        ORDER BY parent.label, current_total_cents DESC, previous_total_cents DESC, subcategory.label
      `, parameters),
    ]);
    return {
      current,
      previous: prior,
      categories: categories.rows.map(comparison),
      subcategories: subcategories.rows.map((row) => ({ ...comparison(row), category: row.category })),
    };
  },
};
