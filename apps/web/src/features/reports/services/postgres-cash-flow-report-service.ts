import type { CashFlowMonth, CashFlowReport } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

type SummaryRow = {
  income_cents: string;
  expense_cents: string;
  income_count: string;
  expense_count: string;
};
type MonthRow = SummaryRow & { month: string };

function amount(cents: string | null | undefined) {
  return Number(cents ?? 0) / 100;
}

function rate(income: number, expenses: number) {
  return income === 0 ? null : ((income - expenses) / income) * 100;
}

function month(row: MonthRow): CashFlowMonth {
  const income = amount(row.income_cents);
  const expenses = amount(row.expense_cents);
  return {
    month: row.month,
    income,
    expenses,
    net: income - expenses,
    savingsRate: rate(income, expenses),
    incomeCount: Number(row.income_count),
    expenseCount: Number(row.expense_count),
  };
}

function monthKeys(from: string, to: string) {
  const [fromYear, fromMonth] = from.slice(0, 7).split("-").map(Number);
  const [toYear, toMonth] = to.slice(0, 7).split("-").map(Number);
  const keys: string[] = [];
  let year = fromYear;
  let month = fromMonth;
  while (year < toYear || (year === toYear && month <= toMonth)) {
    keys.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month === 13) {
      year += 1;
      month = 1;
    }
  }
  return keys;
}

export const postgresCashFlowReportService = {
  async getReport(from: string, to: string): Promise<CashFlowReport> {
    const [summary, monthly] = await Promise.all([
      getPostgres().query<SummaryRow>(`
        SELECT
          COALESCE(SUM(amount_cents) FILTER (WHERE entry_kind = 'income'), 0) AS income_cents,
          COALESCE(SUM(amount_cents) FILTER (WHERE entry_kind = 'expense'), 0) AS expense_cents,
          COUNT(*) FILTER (WHERE entry_kind = 'income') AS income_count,
          COUNT(*) FILTER (WHERE entry_kind = 'expense') AS expense_count
        FROM report_transactions
        WHERE entry_kind IN ('income', 'expense')
          AND entry_date >= $1::date AND entry_date <= $2::date
      `, [from, to]),
      getPostgres().query<MonthRow>(`
        SELECT to_char(entry_date, 'YYYY-MM') AS month,
          COALESCE(SUM(amount_cents) FILTER (WHERE entry_kind = 'income'), 0) AS income_cents,
          COALESCE(SUM(amount_cents) FILTER (WHERE entry_kind = 'expense'), 0) AS expense_cents,
          COUNT(*) FILTER (WHERE entry_kind = 'income') AS income_count,
          COUNT(*) FILTER (WHERE entry_kind = 'expense') AS expense_count
        FROM report_transactions
        WHERE entry_kind IN ('income', 'expense')
          AND entry_date >= $1::date AND entry_date <= $2::date
        GROUP BY to_char(entry_date, 'YYYY-MM')
        ORDER BY month
      `, [from, to]),
    ]);
    const income = amount(summary.rows[0]?.income_cents);
    const expenses = amount(summary.rows[0]?.expense_cents);
    return {
      from,
      to,
      income,
      expenses,
      net: income - expenses,
      savingsRate: rate(income, expenses),
      incomeCount: Number(summary.rows[0]?.income_count ?? 0),
      expenseCount: Number(summary.rows[0]?.expense_count ?? 0),
      months: monthKeys(from, to).map((key) => {
        const row = monthly.rows.find((item) => item.month === key);
        return row ? month(row) : {
          month: key,
          income: 0,
          expenses: 0,
          net: 0,
          savingsRate: null,
          incomeCount: 0,
          expenseCount: 0,
        };
      }),
    };
  },
};
