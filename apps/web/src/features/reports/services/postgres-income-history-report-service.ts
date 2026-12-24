import type { IncomeHistoryReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type HistoryRow = { financial_year: number; financial_month: number; amount_cents: string };
type LedgerRow = { financial_year: number; financial_month: number; amount_cents: string; report_source: "historical_import" | "ledger" };

function dollars(cents: string) {
  return Number(cents) / 100;
}

export const postgresIncomeHistoryReportService = {
  async getReport(): Promise<IncomeHistoryReport> {
    const [historyResult, ledgerResult] = await Promise.all([
      getPostgres().query<HistoryRow>(`
        SELECT financial_year, financial_month, amount_cents
        FROM monthly_income_history ORDER BY financial_year, financial_month
      `),
      getPostgres().query<LedgerRow>(`
        SELECT EXTRACT(YEAR FROM entry_date)::int AS financial_year,
          EXTRACT(MONTH FROM entry_date)::int AS financial_month,
          SUM(amount_cents) AS amount_cents,
          CASE WHEN BOOL_OR(report_source = 'ledger') THEN 'ledger' ELSE 'historical_import' END AS report_source
        FROM report_transactions
        WHERE entry_kind = 'income'
        GROUP BY EXTRACT(YEAR FROM entry_date)::int, EXTRACT(MONTH FROM entry_date)::int
        ORDER BY financial_year, financial_month
      `),
    ]);
    const history = new Map<number, Map<number, number>>();
    for (const row of historyResult.rows) {
      const months = history.get(row.financial_year) ?? new Map<number, number>();
      months.set(row.financial_month, dollars(row.amount_cents));
      history.set(row.financial_year, months);
    }
    const ledger = new Map<number, { months: Map<number, number>; source: "historical_import" | "ledger" }>();
    for (const row of ledgerResult.rows) {
      const year = ledger.get(row.financial_year) ?? { months: new Map<number, number>(), source: row.report_source };
      year.months.set(row.financial_month, dollars(row.amount_cents));
      if (row.report_source === "ledger") year.source = "ledger";
      ledger.set(row.financial_year, year);
    }
    const years = new Set([...history.keys(), ...ledger.keys()]);
    return {
      years: [...years].sort((left, right) => left - right).map((year) => {
        const liveData = ledger.get(year);
        const sourceMonths = liveData?.months ?? history.get(year) ?? new Map<number, number>();
        return {
          year,
          months: Array.from({ length: 12 }, (_, index) => sourceMonths.get(index + 1) ?? 0),
          source: liveData?.source ?? "excel_history",
        };
      }),
    };
  },
};
