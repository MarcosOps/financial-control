import type { ExpenseTimelineReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type TimelineRow = { month: string; total_cents: string; entry_count: string };

function dollars(cents: string) {
  return Number(cents) / 100;
}

export const postgresExpenseTimelineReportService = {
  async getReport(filters: { from: string; to: string; categories: string[]; subcategory?: string }): Promise<ExpenseTimelineReport> {
    const result = await getPostgres().query<TimelineRow>(`
      SELECT to_char(entry.entry_date, 'YYYY-MM') AS month,
        COALESCE(SUM(entry.amount_cents), 0) AS total_cents,
        COUNT(*) AS entry_count
      FROM report_transactions entry
      JOIN categories subcategory ON subcategory.id = entry.category_id
      JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
      WHERE entry.entry_kind = 'expense'
        AND entry.entry_date >= $1::date
        AND entry.entry_date <= $2::date
        AND parent.label = ANY($3::text[])
        AND ($4::text IS NULL OR subcategory.label = $4)
      GROUP BY to_char(entry.entry_date, 'YYYY-MM')
      ORDER BY month
    `, [filters.from, filters.to, filters.categories, filters.subcategory ?? null]);
    const points = result.rows.map((row) => ({ month: row.month, total: dollars(row.total_cents), count: Number(row.entry_count) }));
    return {
      from: filters.from,
      to: filters.to,
      total: points.reduce((total, point) => total + point.total, 0),
      count: points.reduce((total, point) => total + point.count, 0),
      points,
    };
  },
};
