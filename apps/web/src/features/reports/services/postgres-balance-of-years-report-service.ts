import type { BalanceOfYearsItem, BalanceOfYearsReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type HistoryRow = { financial_year: number; income_cents: string; savings_cents: string };
type HistoryCategoryRow = { financial_year: number; parent_category_label: string; amount_cents: string };
type ReportSource = "historical_import" | "ledger";
type LedgerIncomeRow = { financial_year: number; amount_cents: string; report_source: ReportSource };
type LedgerExpenseRow = { financial_year: number; category: string; amount_cents: string; report_source: ReportSource };
type RegisteredSavingsRow = { financial_year: number; amount_cents: string };
type ParentCategoryRow = { label: string };

function dollars(cents: string) {
  return Number(cents) / 100;
}

const categoryOrder = ["HOUSE", "LEISURE", "TRIPS", "PERSONAL EXPENSES", "TRANSPORT", "NOAH"];

export const postgresBalanceOfYearsReportService = {
  async getReport(): Promise<BalanceOfYearsReport> {
    const [historyResult, historyCategoryResult, ledgerIncomeResult, ledgerExpenseResult, registeredSavingsResult, parentCategoryResult] = await Promise.all([
      getPostgres().query<HistoryRow>(`
        SELECT financial_year, income_cents, savings_cents
        FROM annual_financial_history
        ORDER BY financial_year
      `),
      getPostgres().query<HistoryCategoryRow>(`
        SELECT financial_year, parent_category_label, amount_cents
        FROM annual_category_spending_history
        ORDER BY financial_year, parent_category_label
      `),
      getPostgres().query<LedgerIncomeRow>(`
        SELECT EXTRACT(YEAR FROM entry_date)::int AS financial_year, SUM(amount_cents) AS amount_cents,
          CASE WHEN BOOL_OR(report_source = 'ledger') THEN 'ledger' ELSE 'historical_import' END AS report_source
        FROM report_transactions
        WHERE entry_kind = 'income'
        GROUP BY EXTRACT(YEAR FROM entry_date)::int
      `),
      getPostgres().query<LedgerExpenseRow>(`
        SELECT EXTRACT(YEAR FROM entry.entry_date)::int AS financial_year,
          parent.label AS category, SUM(entry.amount_cents) AS amount_cents,
          CASE WHEN BOOL_OR(entry.report_source = 'ledger') THEN 'ledger' ELSE 'historical_import' END AS report_source
        FROM report_transactions entry
        JOIN categories subcategory ON subcategory.id = entry.category_id
        JOIN parent_categories parent ON parent.id = subcategory.parent_category_id
        WHERE entry.entry_kind = 'expense'
        GROUP BY EXTRACT(YEAR FROM entry.entry_date)::int, parent.label
      `),
      getPostgres().query<RegisteredSavingsRow>(`
        SELECT EXTRACT(YEAR FROM contribution_date)::int AS financial_year,
          SUM(CASE WHEN direction = 'contribution' THEN amount_cents ELSE -amount_cents END) AS amount_cents
        FROM investment_contributions
        WHERE status = 'active'
        GROUP BY EXTRACT(YEAR FROM contribution_date)::int
      `),
      getPostgres().query<ParentCategoryRow>(`
        SELECT label FROM parent_categories
        WHERE category_kind = 'expense' AND active = TRUE
        ORDER BY label
      `),
    ]);

    const categories = [
      ...categoryOrder.filter((category) => parentCategoryResult.rows.some((row) => row.label === category)),
      ...parentCategoryResult.rows.map((row) => row.label).filter((category) => !categoryOrder.includes(category)),
    ];
    const historyByYear = new Map(historyResult.rows.map((row) => [row.financial_year, row]));
    const historicalCategories = new Map<number, Map<string, number>>();
    for (const row of historyCategoryResult.rows) {
      const values = historicalCategories.get(row.financial_year) ?? new Map<string, number>();
      values.set(row.parent_category_label, dollars(row.amount_cents));
      historicalCategories.set(row.financial_year, values);
    }
    const incomeByYear = new Map(ledgerIncomeResult.rows.map((row) => [row.financial_year, { amount: dollars(row.amount_cents), source: row.report_source }]));
    const registeredSavingsByYear = new Map(registeredSavingsResult.rows.map((row) => [row.financial_year, dollars(row.amount_cents)]));
    const ledgerCategories = new Map<number, Map<string, { amount: number; source: ReportSource }>>();
    for (const row of ledgerExpenseResult.rows) {
      const values = ledgerCategories.get(row.financial_year) ?? new Map<string, { amount: number; source: ReportSource }>();
      values.set(row.category, { amount: dollars(row.amount_cents), source: row.report_source });
      ledgerCategories.set(row.financial_year, values);
    }

    const allYears = new Set([
      ...historyByYear.keys(),
      ...incomeByYear.keys(),
      ...ledgerCategories.keys(),
      ...registeredSavingsByYear.keys(),
    ]);
    const years: BalanceOfYearsItem[] = [...allYears].sort((left, right) => left - right).map((year) => {
      const historical = historyByYear.get(year);
      const liveIncome = incomeByYear.get(year);
      const liveExpenseValues = ledgerCategories.get(year);
      const historicalExpenseValues = historicalCategories.get(year) ?? new Map<string, number>();
      const useLiveExpenses = categories.some((category) => liveExpenseValues?.has(category));
      const expensesSource = categories.some((category) => liveExpenseValues?.get(category)?.source === "ledger") ? "ledger" : "historical_import";
      const expensesByCategory = Object.fromEntries(categories.map((category) => [
        category,
        useLiveExpenses ? (liveExpenseValues?.get(category)?.amount ?? 0) : (historicalExpenseValues.get(category) ?? 0),
      ]));
      return {
        year,
        income: liveIncome?.amount ?? (historical ? dollars(historical.income_cents) : 0),
        savings: registeredSavingsByYear.get(year) ?? (historical ? dollars(historical.savings_cents) : 0),
        expenseTotal: Object.values(expensesByCategory).reduce((total, value) => total + value, 0),
        incomeGrowthPercent: null,
        expensesByCategory,
        incomeSource: liveIncome?.source ?? "excel_history",
        expensesSource: useLiveExpenses ? expensesSource : "excel_history",
        savingsSource: registeredSavingsByYear.has(year) || !historical ? "registered_contributions" : "legacy_budget",
      };
    });

    for (let index = 1; index < years.length; index += 1) {
      const previous = years[index - 1].income;
      years[index].incomeGrowthPercent = previous === 0 ? null : ((years[index].income / previous) - 1) * 100;
    }
    const growths = years.flatMap((item) => item.incomeGrowthPercent === null ? [] : [item.incomeGrowthPercent]);
    return {
      years,
      categories,
      averageIncomeGrowthPercent: growths.length ? growths.reduce((total, value) => total + value, 0) / growths.length : null,
      historyThroughYear: Math.max(...historyByYear.keys()),
    };
  },
};
