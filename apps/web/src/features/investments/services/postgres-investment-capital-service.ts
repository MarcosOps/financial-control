import type { InvestmentTradeBalance } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";

export type InvestmentCapitalAccountCode = "NON_REGISTERED" | "TFSA" | "RRSP_WEALTHSIMPLE" | "CRYPTO";

export type InvestmentCapitalEvent = {
  accountCode: InvestmentCapitalAccountCode;
  date: string;
  amount: number;
  kind: "external_contribution" | "transfer_out" | "investment_transfer_in" | "opening_capital";
};

type ContributionRow = { account_code: InvestmentCapitalAccountCode; activity_date: string; cash_amount_cents: string };
type TransferRow = {
  from_account_code: InvestmentCapitalAccountCode;
  destination_kind: "WEALTHSIMPLE" | "INVESTMENT_ACCOUNT";
  destination_account_code: InvestmentCapitalAccountCode | "WEALTHSIMPLE";
  transfer_date: string;
  amount_cents: string;
};
type OpeningCapitalRow = { account_code: InvestmentCapitalAccountCode; effective_date: string; amount_cents: string };
type TradeCashRow = { account_code: InvestmentCapitalAccountCode; activity_cents: string; dividend_cents: string; opening_cents: string; adjustment_cents: string };

function money(value: string) {
  return Number(value) / 100;
}

/**
 * The single source for investment capital. It deliberately separates the
 * brokerage activity import from its cash-transfer interpretation.
 */
export const postgresInvestmentCapitalService = {
  async events(): Promise<InvestmentCapitalEvent[]> {
    const database = getPostgres();
    const [contributions, transfers, openingCapital] = await Promise.all([
      database.query<ContributionRow>(`
        SELECT activity.account_code, activity.activity_date::text, activity.cash_amount_cents
        FROM investment_activities activity
        WHERE activity.status = 'active'
          AND activity.activity_kind = 'CASH_MOVEMENT'
          AND activity.cash_amount_cents > 0
          AND (
            activity.description LIKE 'Deposit%'
            OR activity.description LIKE 'Interac e-Transfer%'
            OR activity.description LIKE 'Money transfer into%'
            OR activity.description = 'Manual contribution from Wealthsimple'
          )
          AND NOT EXISTS (
            SELECT 1 FROM investment_cash_transfers transfer
            WHERE transfer.status = 'active'
              AND transfer.matched_destination_activity_id = activity.id
          )
      `),
      database.query<TransferRow>(`
        SELECT from_account_code, destination_kind, destination_account_code,
          transfer_date::text, amount_cents
        FROM investment_cash_transfers
        WHERE status = 'active'
      `),
      database.query<OpeningCapitalRow>(`
        SELECT account_code, effective_date::text, amount_cents
        FROM investment_account_opening_capital
      `),
    ]);

    const importedContributionAccounts = new Set(contributions.rows.map((row) => row.account_code));
    const events: InvestmentCapitalEvent[] = contributions.rows.map((row) => ({
      accountCode: row.account_code,
      date: row.activity_date,
      amount: money(row.cash_amount_cents),
      kind: "external_contribution",
    }));

    // An opening balance only fills a history gap. It must never duplicate an
    // imported brokerage deposit for the same account.
    for (const row of openingCapital.rows) {
      if (!importedContributionAccounts.has(row.account_code)) {
        events.push({
          accountCode: row.account_code,
          date: row.effective_date,
          amount: money(row.amount_cents),
          kind: "opening_capital",
        });
      }
    }

    for (const row of transfers.rows) {
      const amount = money(row.amount_cents);
      events.push({ accountCode: row.from_account_code, date: row.transfer_date, amount: -amount, kind: "transfer_out" });
      if (row.destination_kind === "INVESTMENT_ACCOUNT") {
        events.push({
          accountCode: row.destination_account_code as InvestmentCapitalAccountCode,
          date: row.transfer_date,
          amount,
          kind: "investment_transfer_in",
        });
      }
    }

    return events;
  },

  async tradeBalances(): Promise<InvestmentTradeBalance[]> {
    const result = await getPostgres().query<TradeCashRow>(`
      WITH activity_cash AS (
        SELECT account_code, SUM(cash_amount_cents) AS cents
        FROM investment_activities
        WHERE status = 'active'
          AND activity_kind IN ('CASH_MOVEMENT', 'BUY', 'SELL', 'FEE', 'TAX', 'RETURN_OF_CAPITAL')
        GROUP BY account_code
      ), dividends AS (
        SELECT account_code, SUM(amount_cents) AS cents
        FROM investment_dividends
        WHERE status = 'active'
        GROUP BY account_code
      ), opening AS (
        SELECT opening_balance.account_code, SUM(opening_balance.amount_cents) AS cents
        FROM investment_account_opening_capital opening_balance
        WHERE NOT EXISTS (
          SELECT 1
          FROM investment_activities activity
          WHERE activity.status = 'active'
            AND activity.account_code = opening_balance.account_code
            AND activity.activity_kind = 'CASH_MOVEMENT'
            AND activity.cash_amount_cents > 0
            AND (
              activity.description LIKE 'Deposit%'
              OR activity.description LIKE 'Interac e-Transfer%'
              OR activity.description LIKE 'Money transfer into%'
              OR activity.description = 'Manual contribution from Wealthsimple'
            )
        )
        GROUP BY account_code
      ), adjustments AS (
        SELECT account_code, SUM(amount_cents) AS cents
        FROM investment_trade_cash_adjustments
        WHERE status = 'active'
        GROUP BY account_code
      )
      SELECT accounts.account_code,
        COALESCE(activity_cash.cents, 0)::text AS activity_cents,
        COALESCE(dividends.cents, 0)::text AS dividend_cents,
        COALESCE(opening.cents, 0)::text AS opening_cents,
        COALESCE(adjustments.cents, 0)::text AS adjustment_cents
      FROM (VALUES ('NON_REGISTERED'), ('TFSA'), ('RRSP_WEALTHSIMPLE'), ('CRYPTO')) AS accounts(account_code)
      LEFT JOIN activity_cash ON activity_cash.account_code = accounts.account_code
      LEFT JOIN dividends ON dividends.account_code = accounts.account_code
      LEFT JOIN opening ON opening.account_code = accounts.account_code
      LEFT JOIN adjustments ON adjustments.account_code = accounts.account_code
      ORDER BY CASE accounts.account_code
        WHEN 'NON_REGISTERED' THEN 1
        WHEN 'TFSA' THEN 2
        WHEN 'RRSP_WEALTHSIMPLE' THEN 3
        WHEN 'CRYPTO' THEN 4
      END
    `);
    const names: Record<InvestmentCapitalAccountCode, string> = {
      NON_REGISTERED: 'Non-registered', TFSA: 'TFSA', RRSP_WEALTHSIMPLE: 'RRSP (Wealthsimple)', CRYPTO: 'Crypto',
    };
    return result.rows.map((row) => ({
      account: row.account_code,
      name: names[row.account_code],
      availableToTrade: money(row.activity_cents) + money(row.dividend_cents) + money(row.opening_cents) + money(row.adjustment_cents),
    }));
  },
};
