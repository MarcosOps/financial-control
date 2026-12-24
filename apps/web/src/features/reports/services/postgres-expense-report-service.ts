import type {
  ExpenseReport,
  ExpenseReportRow,
  ExpenseSubcategoryReportRow,
} from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";
import { previousPeriod } from "@/features/reports/domain/report-period";

type AggregateRow = { label: string; total_cents: string; entry_count: string };
type SubcategoryRow = AggregateRow & { category: string };

function amount(cents: string | null | undefined) {
  return Number(cents ?? 0) / 100;
}

function dateRange(from?: string, to?: string) {
  return [from ?? null, to ?? null];
}

async function total(from?: string, to?: string) {
  const result = await getPostgres().query<{ total_cents: string; entry_count: string }>(
    `
      SELECT COALESCE(SUM(amount_cents), 0) AS total_cents, COUNT(*) AS entry_count
      FROM report_transactions
      WHERE entry_kind = 'expense'
        AND ($1::date IS NULL OR entry_date >= $1::date)
        AND ($2::date IS NULL OR entry_date <= $2::date)
    `,
    dateRange(from, to),
  );
  return { total: amount(result.rows[0]?.total_cents), count: Number(result.rows[0]?.entry_count ?? 0) };
}

function aggregate(rows: AggregateRow[]): ExpenseReportRow[] {
  return rows.map((row) => ({ label: row.label, total: amount(row.total_cents), count: Number(row.entry_count) }));
}

export const postgresExpenseReportService = {
  async getReport(from?: string, to?: string): Promise<ExpenseReport> {
    const [summary, categoryResult, subcategoryResult, sourceResult] = await Promise.all([
      total(from, to),
      getPostgres().query<AggregateRow>(
        `
        SELECT parent.label, SUM(t.amount_cents) AS total_cents, COUNT(*) AS entry_count
        FROM report_transactions t
        JOIN categories subcategory ON subcategory.id = t.category_id
        JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
        WHERE t.entry_kind = 'expense'
          AND ($1::date IS NULL OR t.entry_date >= $1::date)
          AND ($2::date IS NULL OR t.entry_date <= $2::date)
        GROUP BY parent.label ORDER BY total_cents DESC, parent.label
      `,
        dateRange(from, to),
      ),
      getPostgres().query<SubcategoryRow>(
        `
        SELECT parent.label AS category, subcategory.label, SUM(t.amount_cents) AS total_cents, COUNT(*) AS entry_count
        FROM report_transactions t
        JOIN categories subcategory ON subcategory.id = t.category_id
        JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
        WHERE t.entry_kind = 'expense'
          AND ($1::date IS NULL OR t.entry_date >= $1::date)
          AND ($2::date IS NULL OR t.entry_date <= $2::date)
        GROUP BY parent.label, subcategory.label ORDER BY parent.label, total_cents DESC, subcategory.label
      `,
        dateRange(from, to),
      ),
      getPostgres().query<AggregateRow>(
        `
        SELECT COALESCE(t.payment_source, 'Unknown') AS label, SUM(t.amount_cents) AS total_cents, COUNT(*) AS entry_count
        FROM report_transactions t
        WHERE t.entry_kind = 'expense'
          AND ($1::date IS NULL OR t.entry_date >= $1::date)
          AND ($2::date IS NULL OR t.entry_date <= $2::date)
        GROUP BY t.payment_source ORDER BY total_cents DESC, label
      `,
        dateRange(from, to),
      ),
    ]);
    const previous = previousPeriod(from, to);
    const previousTotal = previous ? (await total(previous.from, previous.to)).total : null;
    return {
      ...summary,
      previousTotal,
      categories: aggregate(categoryResult.rows),
      subcategories: subcategoryResult.rows.map((row) => ({
        category: row.category,
        label: row.label,
        total: amount(row.total_cents),
        count: Number(row.entry_count),
      })),
      sources: aggregate(sourceResult.rows),
    };
  },
};
