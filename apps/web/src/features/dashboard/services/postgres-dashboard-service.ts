import type { DashboardAccountPerformanceHistoryItem, DashboardInvestmentHistoryItem, DashboardInvestmentItem, DashboardReport } from "@financial/contracts";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";
import { postgresCryptoPortfolioService, postgresNonRegisteredPortfolioService, postgresRrspWealthsimplePortfolioService, postgresTfsaPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";
import { postgresInvestmentCapitalService, type InvestmentCapitalAccountCode } from "@/features/investments/services/postgres-investment-capital-service";
import { postgresGroupRrspService } from "@/features/investments/services/postgres-group-rrsp-service";
import { postgresCashFlowReportService } from "@/features/reports/services/postgres-cash-flow-report-service";
import { postgresExpenseReportService } from "@/features/reports/services/postgres-expense-report-service";
import { postgresPropertiesReportService } from "@/features/reports/services/postgres-properties-report-service";
import { getPostgres } from "@/lib/postgres";

type InvestmentSnapshotRow = {
  account_code: InvestmentCapitalAccountCode;
  year: string;
  market_value_cents: string;
};

type GroupRrspEntryRow = {
  entry_date: string;
  total_purchased_cents: string;
  account_value_cents: string;
};

function torontoDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function monthEnd(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
}

function emptyInvestmentValues(): Record<InvestmentCapitalAccountCode, number> {
  return { NON_REGISTERED: 0, TFSA: 0, RRSP_WEALTHSIMPLE: 0, CRYPTO: 0 };
}

async function investmentHistory(currentYear: number): Promise<{
  investmentHistory: DashboardInvestmentHistoryItem[];
  accountPerformanceHistory: DashboardAccountPerformanceHistoryItem[];
}> {
  const database = getPostgres();
  const [snapshots, groupRrspEntries, capitalEvents] = await Promise.all([
    database.query<InvestmentSnapshotRow>(`
      SELECT DISTINCT ON (account_code, EXTRACT(YEAR FROM snapshot_date))
        account_code,
        EXTRACT(YEAR FROM snapshot_date)::integer::text AS year,
        market_value_cents
      FROM investment_account_snapshots
      ORDER BY account_code, EXTRACT(YEAR FROM snapshot_date), snapshot_date DESC
    `),
    database.query<GroupRrspEntryRow>(`
      SELECT entry_date::text, total_purchased_cents, total_purchased_cents + investment_return_cents AS account_value_cents
      FROM group_rrsp_entries
      WHERE status = 'active'
      ORDER BY entry_date
    `),
    postgresInvestmentCapitalService.events(),
  ]);

  const valuesByYear = new Map<number, Record<InvestmentCapitalAccountCode, number>>();
  for (const row of snapshots.rows) {
    const year = Number(row.year);
    const values = valuesByYear.get(year) ?? emptyInvestmentValues();
    values[row.account_code] = Number(row.market_value_cents) / 100;
    valuesByYear.set(year, values);
  }

  const firstSnapshotYear = Math.min(...valuesByYear.keys());
  const years = Array.from({ length: currentYear - firstSnapshotYear + 1 }, (_, index) => firstSnapshotYear + index);
  let previousTotal = 0;
  const performanceValues = years.map((year) => {
    const values = valuesByYear.get(year) ?? emptyInvestmentValues();
    const groupRrsp = groupRrspEntries.rows
      .filter((entry) => Number(entry.entry_date.slice(0, 4)) <= year)
      .reduce((total, entry) => total + Number(entry.account_value_cents) / 100, 0);
    const total = values.NON_REGISTERED + values.TFSA + values.RRSP_WEALTHSIMPLE + values.CRYPTO + groupRrsp;
    const growthPercent = previousTotal === 0 ? null : ((total / previousTotal) - 1) * 100;
    previousTotal = total;
    return {
      year,
      nonRegistered: values.NON_REGISTERED,
      tfsa: values.TFSA,
      rrspWealthsimple: values.RRSP_WEALTHSIMPLE,
      groupRrsp,
      crypto: values.CRYPTO,
      total,
      growthPercent,
    };
  });

  const netDeposited = { NON_REGISTERED: 0, TFSA: 0, RRSP_WEALTHSIMPLE: 0, CRYPTO: 0, GROUP_RRSP: 0 };
  const accountPerformanceHistory = years.map((year, index) => {
    const annualNetDeposited = { NON_REGISTERED: 0, TFSA: 0, RRSP_WEALTHSIMPLE: 0, CRYPTO: 0, GROUP_RRSP: 0 };
    for (const event of capitalEvents) {
      if (Number(event.date.slice(0, 4)) === year) {
        annualNetDeposited[event.accountCode] += event.amount;
      }
    }
    const groupEntries = groupRrspEntries.rows.filter((entry) => Number(entry.entry_date.slice(0, 4)) === year);
    annualNetDeposited.GROUP_RRSP = groupEntries.reduce((total, entry) => total + Number(entry.total_purchased_cents) / 100, 0);
    netDeposited.NON_REGISTERED += annualNetDeposited.NON_REGISTERED;
    netDeposited.TFSA += annualNetDeposited.TFSA;
    netDeposited.RRSP_WEALTHSIMPLE += annualNetDeposited.RRSP_WEALTHSIMPLE;
    netDeposited.CRYPTO += annualNetDeposited.CRYPTO;
    netDeposited.GROUP_RRSP += annualNetDeposited.GROUP_RRSP;
    const values = valuesByYear.get(year) ?? emptyInvestmentValues();
    return {
      year,
      accounts: {
        nonRegistered: { annualNetDeposited: annualNetDeposited.NON_REGISTERED, netDeposited: netDeposited.NON_REGISTERED, closingValue: values.NON_REGISTERED },
        tfsa: { annualNetDeposited: annualNetDeposited.TFSA, netDeposited: netDeposited.TFSA, closingValue: values.TFSA },
        rrspWealthsimple: { annualNetDeposited: annualNetDeposited.RRSP_WEALTHSIMPLE, netDeposited: netDeposited.RRSP_WEALTHSIMPLE, closingValue: values.RRSP_WEALTHSIMPLE },
        groupRrsp: { annualNetDeposited: annualNetDeposited.GROUP_RRSP, netDeposited: netDeposited.GROUP_RRSP, closingValue: performanceValues[index].groupRrsp },
        crypto: { annualNetDeposited: annualNetDeposited.CRYPTO, netDeposited: netDeposited.CRYPTO, closingValue: values.CRYPTO },
      },
    };
  });

  return { investmentHistory: performanceValues, accountPerformanceHistory };
}

export const postgresDashboardService = {
  async getReport(): Promise<DashboardReport> {
    const asOf = torontoDate();
    const year = Number(asOf.slice(0, 4));
    const month = Number(asOf.slice(5, 7));
    const annualFrom = `${year}-01-01`;
    const annualTo = `${year}-12-31`;
    const monthlyFrom = `${year}-${String(month).padStart(2, "0")}-01`;
    const monthlyTo = monthEnd(year, month);
    const [forms, cashFlow, annualExpenses, monthlyExpenses, nonRegistered, tfsa, rrsp, crypto, groupRrsp, history, properties] = await Promise.all([
      postgresFormsService.getSnapshot(),
      postgresCashFlowReportService.getReport(annualFrom, annualTo),
      postgresExpenseReportService.getReport(annualFrom, annualTo),
      postgresExpenseReportService.getReport(monthlyFrom, monthlyTo),
      postgresNonRegisteredPortfolioService.getReport(),
      postgresTfsaPortfolioService.getReport(),
      postgresRrspWealthsimplePortfolioService.getReport(),
      postgresCryptoPortfolioService.getReport(),
      postgresGroupRrspService.getReport(),
      investmentHistory(year),
      postgresPropertiesReportService.getReport({ from: "2000-01-01", to: asOf }),
    ]);

    const latestCapital = history.accountPerformanceHistory.at(-1)?.accounts;
    const investments: DashboardInvestmentItem[] = [
      { name: "Non-registered", bookCost: nonRegistered.summary.bookCost, marketValue: nonRegistered.summary.marketValue ?? 0, totalReturn: nonRegistered.summary.totalReturn ?? 0, netCapitalInvested: latestCapital?.nonRegistered.netDeposited, lifetimePerformance: (nonRegistered.summary.marketValue ?? 0) - (latestCapital?.nonRegistered.netDeposited ?? 0) },
      { name: "TFSA", bookCost: tfsa.summary.bookCost, marketValue: tfsa.summary.marketValue ?? 0, totalReturn: tfsa.summary.totalReturn ?? 0, netCapitalInvested: latestCapital?.tfsa.netDeposited, lifetimePerformance: (tfsa.summary.marketValue ?? 0) - (latestCapital?.tfsa.netDeposited ?? 0) },
      { name: "RRSP (Wealthsimple)", bookCost: rrsp.summary.bookCost, marketValue: rrsp.summary.marketValue ?? 0, totalReturn: rrsp.summary.totalReturn ?? 0, netCapitalInvested: latestCapital?.rrspWealthsimple.netDeposited, lifetimePerformance: (rrsp.summary.marketValue ?? 0) - (latestCapital?.rrspWealthsimple.netDeposited ?? 0) },
      { name: "Group RRSP", bookCost: groupRrsp.summary.totalPurchased, marketValue: groupRrsp.summary.accountValue, totalReturn: groupRrsp.summary.investmentReturn, netCapitalInvested: latestCapital?.groupRrsp.netDeposited, lifetimePerformance: groupRrsp.summary.accountValue - (latestCapital?.groupRrsp.netDeposited ?? 0) },
      { name: "Crypto", bookCost: crypto.summary.bookCost, marketValue: crypto.summary.marketValue ?? 0, totalReturn: crypto.summary.totalReturn ?? 0, netCapitalInvested: latestCapital?.crypto.netDeposited, lifetimePerformance: (crypto.summary.marketValue ?? 0) - (latestCapital?.crypto.netDeposited ?? 0) },
    ];
    const dividends: DashboardInvestmentItem[] = [
      { name: "Non-registered", bookCost: 0, marketValue: nonRegistered.summary.dividends, totalReturn: 0 },
      { name: "TFSA", bookCost: 0, marketValue: tfsa.summary.dividends, totalReturn: 0 },
      { name: "RRSP (Wealthsimple)", bookCost: 0, marketValue: rrsp.summary.dividends, totalReturn: 0 },
    ];
    const calculatedCash = forms.cashBalances.reduce((total, item) => total + item.calculated, 0);
    const calculatedCardDebt = forms.cardBalances.reduce((total, item) => total + item.calculated, 0);
    const investmentsValue = investments.reduce((total, item) => total + item.marketValue, 0);
    const investmentsCapitalBase = investments.reduce((total, item) => total + (item.netCapitalInvested ?? 0), 0);
    const investmentsLifetimeGain = investments.reduce((total, item) => total + (item.lifetimePerformance ?? 0), 0);
    const propertiesReportedValue = properties.properties.reduce((total, item) => total + (item.reportedValue ?? 0), 0);
    const propertiesMortgageDebt = properties.properties.reduce((total, item) => total + (item.mortgageBalance ?? 0), 0);
    const propertiesEquity = properties.properties.reduce((total, item) => total + (item.equity ?? 0), 0);
    const propertiesPurchaseValue = properties.properties.reduce((total, item) => total + (item.purchaseValue ?? 0), 0);
    const propertiesMarketGain = propertiesReportedValue - propertiesPurchaseValue;
    // Rental income remains inside the property ledger. It reduces the cash
    // personally invested in a property without changing any personal account.
    const propertiesCapitalBase = properties.netCashInvested;
    const propertiesNetCashResult = propertiesEquity - properties.netCashInvested;
    // This is an investment/property return base. Credit-card debt remains a
    // liability in net worth, but does not change the return of these assets.
    const portfolioCapitalBase = investmentsCapitalBase + propertiesCapitalBase;
    const totalPortfolioGain = investmentsLifetimeGain + propertiesNetCashResult;
    const totalPortfolioReturnPercent = portfolioCapitalBase === 0 ? null : (totalPortfolioGain / portfolioCapitalBase) * 100;
    const propertiesPositionComplete = properties.properties.every((item) => item.equity !== null);

    return {
      asOf,
      year,
      netWorth: calculatedCash + investmentsValue + propertiesEquity - calculatedCardDebt,
      calculatedCash,
      calculatedCardDebt,
      investmentsValue,
      propertiesReportedValue,
      propertiesMortgageDebt,
      propertiesEquity,
      propertiesPositionComplete,
      investmentsCapitalBase,
      propertiesCapitalBase,
      investmentsLifetimeGain,
      propertiesMarketGain,
      propertiesNetCashResult,
      portfolioCapitalBase,
      totalPortfolioGain,
      totalPortfolioReturnPercent,
      income: cashFlow.income,
      expenses: cashFlow.expenses,
      net: cashFlow.net,
      savingsRate: cashFlow.savingsRate,
      annualTopExpenses: annualExpenses.categories.slice(0, 8),
      monthlyTopExpenses: monthlyExpenses.subcategories.slice(0, 8),
      expenseCategories: annualExpenses.categories,
      expenseSubcategories: annualExpenses.subcategories,
      investments,
      investmentHistory: history.investmentHistory,
      accountPerformanceHistory: history.accountPerformanceHistory,
      dividends,
      cashBalances: forms.cashBalances,
      cardBalances: forms.cardBalances,
    };
  },
};
