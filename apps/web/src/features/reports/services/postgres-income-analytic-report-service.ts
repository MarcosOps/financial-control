import type { IncomeAnalyticMonth, IncomeAnalyticReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type CategoryRow = { label: string };
type IncomeRow = { month: string; category: string; total_cents: string };

function monthRange(year: number) {
  return { from: `${year}-01-01`, to: `${year + 1}-01-01` };
}

function emptyMonths(year: number, categories: string[]): IncomeAnalyticMonth[] {
  return Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, "0")}`,
    total: 0,
    byCategory: Object.fromEntries(categories.map((category) => [category, 0])),
  }));
}

export const postgresIncomeAnalyticReportService = {
  async getReport(year: number): Promise<IncomeAnalyticReport> {
    const range = monthRange(year);
    const [categoryResult, incomeResult] = await Promise.all([
      getPostgres().query<CategoryRow>(`
        SELECT label FROM categories
        WHERE category_kind = 'income' AND active = TRUE AND label <> 'Uncategorized'
        ORDER BY CASE label WHEN 'Salary 1' THEN 1 WHEN 'Salary 2' THEN 2 WHEN 'Bonus' THEN 3 WHEN 'Extra' THEN 4 ELSE 99 END, label
      `),
      getPostgres().query<IncomeRow>(`
        SELECT to_char(entry.entry_date, 'YYYY-MM') AS month, category.label AS category,
          COALESCE(SUM(entry.amount_cents), 0) AS total_cents
        FROM report_transactions entry
        JOIN categories category ON category.id = entry.category_id
        WHERE entry.entry_kind = 'income'
          AND entry.entry_date >= $1::date AND entry.entry_date < $2::date
        GROUP BY to_char(entry.entry_date, 'YYYY-MM'), category.label
        ORDER BY month, category.label
      `, [range.from, range.to]),
    ]);
    const analyticDefaults = new Set(["Salary 1", "Salary 2", "Bonus", "Extra"]);
    const usedCategories = new Set(incomeResult.rows.map((row) => row.category));
    const categories = categoryResult.rows
      .map((row) => row.label)
      .filter((label) => analyticDefaults.has(label) || usedCategories.has(label));
    const months = emptyMonths(year, categories);
    for (const row of incomeResult.rows) {
      const month = months.find((item) => item.month === row.month);
      if (!month) continue;
      const total = Number(row.total_cents) / 100;
      month.byCategory[row.category] = total;
      month.total += total;
    }
    const total = months.reduce((sum, month) => sum + month.total, 0);
    const salaryTotal = months.reduce((sum, month) => sum + (month.byCategory["Salary 1"] ?? 0) + (month.byCategory["Salary 2"] ?? 0), 0);
    return { year, total, salaryTotal, extraTotal: total - salaryTotal, categories, months };
  },
};
