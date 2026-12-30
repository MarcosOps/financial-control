import type { PortfolioActivity, PortfolioActivityDraft, PortfolioDividend, PortfolioPosition, PortfolioReport, PortfolioSnapshot, PortfolioSummary } from "@financial/contracts";
import YahooFinance from "yahoo-finance2";
import { postgresInvestmentCapitalService } from "@/features/investments/services/postgres-investment-capital-service";
import { getPostgres } from "@/lib/postgres";

type PortfolioAccount = "NON_REGISTERED" | "TFSA" | "RRSP_WEALTHSIMPLE" | "CRYPTO";
const account = "NON_REGISTERED" as const;
const cashKinds = new Set(["BUY", "SELL", "RETURN_OF_CAPITAL", "NON_CASH_DISTRIBUTION"]);
// LIB is retained from a Wealthsimple corporate action, but has no Yahoo quote.
// Keep it auditable without making every portfolio refresh look like a failure.
const symbolsWithoutPublicQuote = new Set(["LIB"]);
const legacyPositionBasis: Record<string, { firstBuyDate: string; bookCost: number; totalPurchased: number }> = {
  // Wealthsimple's import begins after the Brookfield corporate action. The original
  // cost and acquisition date are retained in the verified Excel portfolio history.
  "BAM.TO": { firstBuyDate: "2020-11-18", bookCost: 77.64, totalPurchased: 77.64 },
};

type ActivityRow = {
  id: string; activity_date: string; activity_kind: PortfolioActivity["kind"]; description: string | null;
  symbol: string | null; security_name: string | null; quantity: string | null; unit_price: string | null;
  commission_cents: string; cash_amount_cents: string; cash_amount: string | null; source: "manual" | "wealthsimple_import" | "excel_import"; created_at: string;
};
type QuoteRow = { symbol: string; price: string; quote_currency: string; cad_fx_rate: string; observed_at: string; provider: string };
type DividendRow = { received_date: string; symbol: string; amount_cents: string };
type SnapshotRow = { snapshot_date: string; market_value_cents: string; book_cost_cents: string; dividends_cents: string; quote_coverage: number };
type YahooFinanceClient = InstanceType<typeof YahooFinance>;

type MutablePosition = {
  symbol: string; securityName?: string; firstBuyDate?: string; shares: number; bookCost: number; totalPurchased: number;
};

function cents(value: number) { return Math.round(value * 100); }
function money(value: string | number) { return Number(value) / 100; }
function number(value: string | null) { return value === null ? undefined : Number(value); }
function rounded(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100; }
function shares(value: number) { return Math.round((value + Number.EPSILON) * 100000000) / 100000000; }
function validDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value); }
function isoDate(value: Date) { return value.toISOString().slice(0, 10); }

function previousMonthEnd(today = new Date()) {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
}

function activity(row: ActivityRow): PortfolioActivity {
  return {
    id: row.id, date: row.activity_date, kind: row.activity_kind, symbol: row.symbol ?? undefined,
    securityName: row.security_name ?? undefined, quantity: number(row.quantity), unitPrice: number(row.unit_price),
    commission: money(row.commission_cents), cashAmount: row.cash_amount === null ? money(row.cash_amount_cents) : Number(row.cash_amount),
    description: row.description ?? undefined, source: row.source,
  };
}

function validDraft(draft: PortfolioActivityDraft) {
  return validDate(draft.date) && (draft.kind === "BUY" || draft.kind === "SELL")
    && /^[A-Z0-9._-]+$/.test(draft.symbol.trim().toUpperCase())
    && draft.securityName.trim().length > 0 && Number.isFinite(draft.quantity) && draft.quantity > 0
    && Number.isFinite(draft.unitPrice) && draft.unitPrice >= 0 && Number.isFinite(draft.commission) && draft.commission >= 0;
}

async function normalizeManualDraft(draft: PortfolioActivityDraft, targetAccount: PortfolioAccount = account) {
  const symbol = draft.symbol.trim().toUpperCase();
  let securityName = draft.securityName.trim();
  if (!securityName) {
    const existing = await getPostgres().query<{ security_name: string }>(`
      SELECT security_name
      FROM investment_activities
      WHERE account_code = $1 AND symbol = $2 AND security_name IS NOT NULL
      ORDER BY activity_date DESC, created_at DESC
      LIMIT 1
    `, [targetAccount, symbol]);
    securityName = existing.rows[0]?.security_name ?? "";
  }
  if (!securityName) {
    try {
      const quote = await new YahooFinance({ suppressNotices: ["yahooSurvey"] }).quote(yahooSymbol(symbol));
      securityName = [quote.longName, quote.shortName, quote.displayName].find((value): value is string => typeof value === "string" && value.trim().length > 0) ?? "";
    } catch {
      throw new Error(`Could not find a security name for ${symbol}. Check the symbol and try again.`);
    }
  }
  if (!securityName) throw new Error(`Could not find a security name for ${symbol}. Check the symbol and try again.`);
  return { ...draft, symbol, securityName };
}

function addActivityToPosition(position: MutablePosition, item: PortfolioActivity) {
  const quantity = item.quantity ?? 0;
  if (item.securityName) position.securityName = item.securityName;
  if (item.kind === "BUY" && quantity > 0) {
    position.shares += quantity;
    position.bookCost += Math.abs(item.cashAmount);
    position.totalPurchased += Math.abs(item.cashAmount);
    position.firstBuyDate = !position.firstBuyDate || item.date < position.firstBuyDate ? item.date : position.firstBuyDate;
  } else if (item.kind === "SELL" && quantity < 0 && position.shares > 0) {
    const sold = Math.min(Math.abs(quantity), position.shares);
    position.bookCost -= (position.bookCost / position.shares) * sold;
    position.shares -= sold;
  } else if ((item.kind === "RETURN_OF_CAPITAL" || item.kind === "NON_CASH_DISTRIBUTION") && item.symbol) {
    position.bookCost += item.cashAmount;
  } else if ((item.kind === "STOCK_DIVIDEND" || item.kind === "CORPORATE_ACTION") && quantity) {
    position.shares += quantity;
  }
}

function yahooSymbol(symbol: string) {
  // Wealthsimple exports Canadian tickers without the Yahoo TSX suffix.
  // Keep this mapping shared by every Wealthsimple portfolio, including historical snapshots.
  if (["VGRO", "XEI", "VDY", "HHIS", "MSTE", "PLTE", "XEQT", "LIB", "XDV", "HUBL", "QQC.F", "ZMI", "ZFL", "ZAG", "QTIP", "XIC", "VUS", "XSH", "QCN", "ZCS", "QAH", "ZEA"].includes(symbol)) return `${symbol}.TO`;
  if (["BTC", "ETH", "XRP"].includes(symbol)) return `${symbol}-CAD`;
  return symbol;
}

function positionEventPriority(kind: PortfolioActivity["kind"]) {
  if (kind === "BUY" || kind === "STOCK_DIVIDEND" || kind === "CORPORATE_ACTION") return 0;
  if (kind === "RETURN_OF_CAPITAL" || kind === "NON_CASH_DISTRIBUTION") return 1;
  if (kind === "SELL") return 2;
  return 3;
}

function withPositions(
  rows: ActivityRow[], dividends: DividendRow[], quotes: QuoteRow[], targetAccount: PortfolioAccount = account,
): PortfolioPosition[] {
  const positions = new Map<string, MutablePosition>();
  rows.slice().sort((left, right) => left.activity_date.localeCompare(right.activity_date)
    || positionEventPriority(left.activity_kind) - positionEventPriority(right.activity_kind)
    || left.created_at.localeCompare(right.created_at)).map(activity).forEach((item) => {
    if (!item.symbol || !cashKinds.has(item.kind) && item.kind !== "STOCK_DIVIDEND" && item.kind !== "CORPORATE_ACTION") return;
    const position = positions.get(item.symbol) ?? { symbol: item.symbol, shares: 0, bookCost: 0, totalPurchased: 0 };
    addActivityToPosition(position, item);
    positions.set(item.symbol, position);
  });
  const dividendBySymbol = new Map<string, number>();
  dividends.forEach((row) => dividendBySymbol.set(row.symbol, (dividendBySymbol.get(row.symbol) ?? 0) + money(row.amount_cents)));
  for (const position of positions.values()) {
    const legacyBasis = targetAccount === "NON_REGISTERED" ? legacyPositionBasis[position.symbol] : undefined;
    if (legacyBasis && position.bookCost === 0 && position.totalPurchased === 0) {
      position.firstBuyDate = legacyBasis.firstBuyDate;
      position.bookCost = legacyBasis.bookCost;
      position.totalPurchased = legacyBasis.totalPurchased;
    }
  }
  const quoteBySymbol = new Map(quotes.map((row) => [row.symbol, row]));
  const draft = [...positions.values()].filter((position) => position.shares > 0.00000001).map((position) => {
    const quote = quoteBySymbol.get(position.symbol);
    const livePrice = quote ? Number(quote.price) : undefined;
    const livePriceCad = livePrice === undefined || !quote ? undefined : livePrice * Number(quote.cad_fx_rate);
    const marketValue = livePriceCad === undefined ? undefined : rounded(livePriceCad * position.shares);
    const bookCost = Math.max(0, rounded(position.bookCost));
    const dividend = dividendBySymbol.get(position.symbol) ?? 0;
    const result: PortfolioPosition = {
      symbol: position.symbol, securityName: position.securityName, firstBuyDate: position.firstBuyDate, shares: shares(position.shares),
      averagePurchased: position.shares ? rounded(bookCost / position.shares) : 0, livePrice, livePriceCad,
      quoteCurrency: quote?.quote_currency, totalPurchased: rounded(position.totalPurchased), bookCost, marketValue,
      returnAmount: marketValue === undefined ? undefined : rounded(marketValue - bookCost),
      returnPercent: marketValue === undefined || bookCost === 0 ? undefined : (marketValue - bookCost) / bookCost,
      dividends: rounded(dividend), dividendPercent: bookCost === 0 ? undefined : dividend / bookCost,
      valueWithDividends: marketValue === undefined ? undefined : rounded(marketValue + dividend),
      totalReturnPercent: marketValue === undefined || bookCost === 0 ? undefined : (marketValue - bookCost + dividend) / bookCost,
    };
    if (result.firstBuyDate) {
      const years = (Date.now() - new Date(`${result.firstBuyDate}T12:00:00`).getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      if (result.valueWithDividends !== undefined && bookCost > 0 && years >= 1) result.annualGrowthPercent = (result.valueWithDividends / bookCost) ** (1 / years) - 1;
    }
    return result;
  });
  const totalMarketValue = draft.reduce((sum, position) => sum + (position.marketValue ?? 0), 0);
  return draft.map((position) => ({ ...position, allocation: position.marketValue === undefined || totalMarketValue === 0 ? undefined : position.marketValue / totalMarketValue })).sort((left, right) => (right.marketValue ?? 0) - (left.marketValue ?? 0));
}

async function rows(targetAccount: PortfolioAccount = account) {
  const database = getPostgres();
  const [activityResult, dividendResult, quoteResult, snapshotResult] = await Promise.all([
    database.query<ActivityRow>(`SELECT id, activity_date::text, activity_kind, description, symbol, security_name, quantity::text, unit_price::text, commission_cents, cash_amount_cents, cash_amount::text, source, created_at::text FROM investment_activities WHERE account_code = $1 AND status = 'active' ORDER BY activity_date DESC, created_at DESC`, [targetAccount]),
    database.query<DividendRow>(`SELECT received_date::text, symbol, amount_cents FROM investment_dividends WHERE account_code = $1 AND status = 'active' ORDER BY received_date`, [targetAccount]),
    database.query<QuoteRow>(`SELECT symbol, price::text, quote_currency, cad_fx_rate::text, observed_at::text, provider FROM investment_price_quotes`),
    database.query<SnapshotRow>(`SELECT snapshot_date::text, market_value_cents, book_cost_cents, dividends_cents, quote_coverage FROM investment_account_snapshots WHERE account_code = $1 ORDER BY snapshot_date`, [targetAccount]),
  ]);
  return { activities: activityResult.rows, dividends: dividendResult.rows, quotes: quoteResult.rows, snapshots: snapshotResult.rows };
}

async function reportFromRows(targetAccount: PortfolioAccount = account): Promise<PortfolioReport> {
  const [data, capitalEvents, tradeBalances] = await Promise.all([rows(targetAccount), postgresInvestmentCapitalService.events(), postgresInvestmentCapitalService.tradeBalances()]);
  const activities = data.activities.map(activity);
  const positions = withPositions(data.activities, data.dividends, data.quotes, targetAccount);
  const feesPaid = activities.filter((item) => item.kind === "FEE").reduce((sum, item) => sum + Math.abs(item.cashAmount), 0)
    + activities.reduce((sum, item) => sum + Math.abs(item.commission), 0);
  const taxPaid = activities.filter((item) => item.kind === "TAX").reduce((sum, item) => sum + Math.abs(item.cashAmount), 0);
  const bookCost = rounded(positions.reduce((sum, position) => sum + position.bookCost, 0));
  const dividends = rounded(positions.reduce((sum, position) => sum + position.dividends, 0));
  const priced = positions.filter((position) => position.marketValue !== undefined);
  const quoteEligiblePositions = positions.filter((position) => !symbolsWithoutPublicQuote.has(position.symbol));
  const marketValue = priced.length === quoteEligiblePositions.length ? rounded(priced.reduce((sum, position) => sum + (position.marketValue ?? 0), 0)) : undefined;
  const totalReturn = marketValue === undefined ? undefined : rounded(marketValue - bookCost + dividends);
  const netCapitalInvested = rounded(capitalEvents
    .filter((event) => event.accountCode === targetAccount)
    .reduce((total, event) => total + event.amount, 0));
  const availableToTrade = rounded(tradeBalances.find((balance) => balance.account === targetAccount)?.availableToTrade ?? 0);
  const latestQuote = data.quotes.map((quote) => quote.observed_at).sort().at(-1);
  const summary: PortfolioSummary = {
    bookCost, marketValue, netCapitalInvested, availableToTrade,
    lifetimePerformance: marketValue === undefined ? undefined : rounded(marketValue - netCapitalInvested),
    dividends, feesPaid: rounded(feesPaid), taxPaid: rounded(taxPaid), totalReturn,
    totalReturnPercent: totalReturn === undefined || bookCost === 0 ? undefined : totalReturn / bookCost,
    activePositions: positions.length, positionsWithQuotes: priced.length, quoteUpdatedAt: latestQuote,
  };
  const snapshots: PortfolioSnapshot[] = data.snapshots.map((snapshot) => ({ date: snapshot.snapshot_date, marketValue: money(snapshot.market_value_cents), bookCost: money(snapshot.book_cost_cents), dividends: money(snapshot.dividends_cents), quoteCoverage: snapshot.quote_coverage }));
  const dividendEntries: PortfolioDividend[] = data.dividends.map((item) => ({ date: item.received_date, symbol: item.symbol, amount: money(item.amount_cents) }));
  return { account: targetAccount, summary, positions, activities, snapshots, dividendEntries };
}

async function persistSnapshot(report: PortfolioReport, snapshotDate?: string) {
  if (report.summary.marketValue === undefined) return;
  await getPostgres().query(`
    INSERT INTO investment_account_snapshots (account_code, snapshot_date, market_value_cents, book_cost_cents, dividends_cents, quote_coverage)
    VALUES ($1, COALESCE($2::date, CURRENT_DATE), $3, $4, $5, $6)
    ON CONFLICT (account_code, snapshot_date) DO UPDATE SET market_value_cents = EXCLUDED.market_value_cents, book_cost_cents = EXCLUDED.book_cost_cents, dividends_cents = EXCLUDED.dividends_cents, quote_coverage = EXCLUDED.quote_coverage, updated_at = NOW()
  `, [report.account, snapshotDate ?? null, cents(report.summary.marketValue), cents(report.summary.bookCost), cents(report.summary.dividends), report.summary.positionsWithQuotes]);
}

async function historicalClose(yahooFinance: YahooFinanceClient, symbol: string, snapshotDate: string) {
  const end = new Date(`${snapshotDate}T00:00:00.000Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 8);
  const finish = new Date(end);
  finish.setUTCDate(finish.getUTCDate() + 1);
  const chart = await yahooFinance.chart(symbol, { period1: isoDate(start), period2: isoDate(finish), interval: "1d" });
  const close = chart.quotes
    .filter((item) => isoDate(item.date) <= snapshotDate)
    .sort((left, right) => left.date.getTime() - right.date.getTime())
    .map((item) => Number(item.close))
    .filter((value) => Number.isFinite(value) && value > 0)
    .at(-1);
  if (close === undefined) throw new Error(`${symbol}: no closing price was available for ${snapshotDate}`);
  return { close, currency: chart.meta.currency ?? "CAD" };
}

async function persistHistoricalMonthEnd(yahooFinance: YahooFinanceClient, snapshotDate: string, targetAccount: PortfolioAccount = account) {
  if (!validDate(snapshotDate)) throw new Error("Month-end snapshot date is invalid.");
  const database = getPostgres();
  const exists = await database.query<{ exists: boolean }>(`SELECT EXISTS(SELECT 1 FROM investment_account_snapshots WHERE account_code = $1 AND snapshot_date = $2::date) AS exists`, [targetAccount, snapshotDate]);
  if (exists.rows[0]?.exists) return [] as string[];

  const data = await rows(targetAccount);
  const monthRows = data.activities.filter((item) => item.activity_date <= snapshotDate);
  const monthDividends = data.dividends.filter((item) => item.received_date <= snapshotDate);
  const monthPositions = withPositions(monthRows, monthDividends, [], targetAccount)
    .filter((position) => !symbolsWithoutPublicQuote.has(position.symbol));
  if (!monthPositions.length) return [] as string[];

  const quoteResults = await Promise.allSettled(monthPositions.map(async (position) => ({
    position,
    quote: await historicalClose(yahooFinance, yahooSymbol(position.symbol), snapshotDate),
  })));
  const unavailable = quoteResults.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  if (unavailable.length) return [`${snapshotDate} month-end snapshot was not saved because ${unavailable.length} historical quote${unavailable.length === 1 ? " was" : "s were"} unavailable.`];
  const historicalQuotes = quoteResults.map((result) => (result as PromiseFulfilledResult<{ position: PortfolioPosition; quote: { close: number; currency: string } }>).value);
  const hasUsdQuote = historicalQuotes.some(({ quote }) => quote.currency === "USD");
  let usdCad = 1;
  if (hasUsdQuote) {
    try { usdCad = (await historicalClose(yahooFinance, "CAD=X", snapshotDate)).close; }
    catch { return [`${snapshotDate} month-end snapshot was not saved because the historical USD/CAD quote was unavailable.`]; }
  }
  const marketValue = rounded(historicalQuotes.reduce((sum, { position, quote }) => sum + position.shares * quote.close * (quote.currency === "USD" ? usdCad : 1), 0));
  const bookCost = rounded(monthPositions.reduce((sum, position) => sum + position.bookCost, 0));
  const dividends = rounded(monthPositions.reduce((sum, position) => sum + position.dividends, 0));
  await database.query(`
    INSERT INTO investment_account_snapshots (account_code, snapshot_date, market_value_cents, book_cost_cents, dividends_cents, quote_coverage)
    VALUES ($1, $2::date, $3, $4, $5, $6)
    ON CONFLICT (account_code, snapshot_date) DO NOTHING
  `, [targetAccount, snapshotDate, cents(marketValue), cents(bookCost), cents(dividends), historicalQuotes.length]);
  return [] as string[];
}

async function persistPreviousMonthClose(yahooFinance: YahooFinanceClient, targetAccount: PortfolioAccount = account) {
  return persistHistoricalMonthEnd(yahooFinance, isoDate(previousMonthEnd()), targetAccount);
}

export const postgresPortfolioService = {
  getReport: (targetAccount: PortfolioAccount) => reportFromRows(targetAccount),

  async create(targetAccount: PortfolioAccount, draft: PortfolioActivityDraft) {
    const normalized = await normalizeManualDraft(draft, targetAccount);
    if (!validDraft(normalized)) throw new Error("Enter a valid date, buy or sell, symbol, name, quantity and price.");
    const gross = cents(normalized.quantity * normalized.unitPrice + normalized.commission);
    await getPostgres().query(`
      INSERT INTO investment_activities (account_code, activity_date, activity_kind, description, symbol, security_name, quantity, unit_price, commission_cents, cash_amount_cents, cash_amount, source)
      VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'manual')
    `, [targetAccount, normalized.date, normalized.kind, `${normalized.kind === "BUY" ? "Bought" : "Sold"} ${normalized.quantity} ${normalized.symbol}`, normalized.symbol, normalized.securityName, normalized.kind === "BUY" ? normalized.quantity : -normalized.quantity, normalized.unitPrice, cents(normalized.commission), normalized.kind === "BUY" ? -gross : gross, normalized.kind === "BUY" ? -gross / 100 : gross / 100]);
    return reportFromRows(targetAccount);
  },

  async correct(targetAccount: PortfolioAccount, id: string, draft: PortfolioActivityDraft) {
    const normalized = await normalizeManualDraft(draft, targetAccount);
    if (!validDraft(normalized)) throw new Error("Enter a valid date, buy or sell, symbol, name, quantity and price.");
    const gross = cents(normalized.quantity * normalized.unitPrice + normalized.commission);
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const original = await client.query<{ id: string }>(`UPDATE investment_activities SET status = 'voided', voided_at = NOW() WHERE id = $1 AND account_code = $2 AND status = 'active' RETURNING id`, [id, targetAccount]);
      if (!original.rowCount) throw new Error("Investment activity was not found or was already changed.");
      await client.query(`INSERT INTO investment_activities (account_code, activity_date, activity_kind, description, symbol, security_name, quantity, unit_price, commission_cents, cash_amount_cents, cash_amount, source, supersedes_activity_id) VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'manual', $12)`, [targetAccount, normalized.date, normalized.kind, `${normalized.kind === "BUY" ? "Bought" : "Sold"} ${normalized.quantity} ${normalized.symbol}`, normalized.symbol, normalized.securityName, normalized.kind === "BUY" ? normalized.quantity : -normalized.quantity, normalized.unitPrice, cents(normalized.commission), normalized.kind === "BUY" ? -gross : gross, normalized.kind === "BUY" ? -gross / 100 : gross / 100, id]);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
    return reportFromRows(targetAccount);
  },

  async void(targetAccount: PortfolioAccount, id: string) {
    const result = await getPostgres().query(`UPDATE investment_activities SET status = 'voided', voided_at = NOW() WHERE id = $1 AND account_code = $2 AND status = 'active'`, [id, targetAccount]);
    if (!result.rowCount) throw new Error("Investment activity was not found or was already deleted.");
  },

  async refreshQuotes(targetAccount: PortfolioAccount, options: { snapshotDate?: string; capturePreviousMonth?: boolean } = {}) {
    if (options.snapshotDate && !validDate(options.snapshotDate)) throw new Error("Snapshot date is invalid.");
    const before = await reportFromRows(targetAccount);
    const symbols = before.positions.map((position) => position.symbol).filter((symbol) => !symbolsWithoutPublicQuote.has(symbol));
    if (!symbols.length) return before;
    const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
    const attempted = await Promise.allSettled(symbols.map(async (symbol) => {
      const remoteSymbol = yahooSymbol(symbol);
      const quote = await yahooFinance.quote(remoteSymbol);
      const price = Number(quote.regularMarketPrice);
      const currency = quote.currency ?? (symbol === "TSLA" ? "USD" : "CAD");
      if (!Number.isFinite(price) || price < 0) throw new Error(`${symbol}: Yahoo Finance quote unavailable`);
      return { symbol, providerSymbol: remoteSymbol, price, currency, provider: "yahoo_finance" };
    }));
    const quoteResults = attempted.filter((result): result is PromiseFulfilledResult<{ symbol: string; providerSymbol: string; price: number; currency: string; provider: string }> => result.status === "fulfilled").map((result) => result.value);
    const warnings = [
      ...attempted.filter((result): result is PromiseRejectedResult => result.status === "rejected").map((result) => result.reason instanceof Error ? result.reason.message : "Quote unavailable"),
    ];
    if (!quoteResults.length) throw new Error(`No current prices were updated. ${warnings.join(" ")}`);
    let usdCad = 1;
    if (quoteResults.some((quote) => quote.currency === "USD")) {
      const quote = await yahooFinance.quote("CAD=X");
      usdCad = Number(quote.regularMarketPrice);
      if (!Number.isFinite(usdCad) || usdCad <= 0) throw new Error("USD/CAD: Yahoo Finance quote unavailable");
    }
    const prices = quoteResults.map((quote) => ({ ...quote, cadFxRate: quote.currency === "USD" ? usdCad : 1 }));
    const now = new Date().toISOString();
    for (const price of prices) {
      await getPostgres().query(`INSERT INTO investment_price_quotes (symbol, provider_symbol, price, quote_currency, cad_fx_rate, observed_at, provider) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7) ON CONFLICT (symbol) DO UPDATE SET provider_symbol = EXCLUDED.provider_symbol, price = EXCLUDED.price, quote_currency = EXCLUDED.quote_currency, cad_fx_rate = EXCLUDED.cad_fx_rate, observed_at = EXCLUDED.observed_at, provider = EXCLUDED.provider, updated_at = NOW()`, [price.symbol, price.providerSymbol, price.price, price.currency, price.cadFxRate, now, price.provider]);
    }
    const report = await reportFromRows(targetAccount);
    await persistSnapshot(report, options.snapshotDate);
    const closeWarnings = options.capturePreviousMonth === false
      ? []
      : await persistPreviousMonthClose(yahooFinance, targetAccount);
    return { ...(await reportFromRows(targetAccount)), quoteWarnings: [...warnings, ...closeWarnings] };
  },

  async captureMonthEnd(snapshotDate: string, mode: "close" | "recover") {
    if (!validDate(snapshotDate)) throw new Error("Month-end snapshot date is invalid.");
    const accounts: PortfolioAccount[] = ["TFSA", "RRSP_WEALTHSIMPLE", "NON_REGISTERED", "CRYPTO"];
    const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
    const failures: string[] = [];
    for (const targetAccount of accounts) {
      try {
        if (mode === "close") {
          await this.refreshQuotes(targetAccount, { snapshotDate, capturePreviousMonth: false });
        } else {
          const warnings = await persistHistoricalMonthEnd(yahooFinance, snapshotDate, targetAccount);
          if (warnings.length) throw new Error(warnings.join(" "));
        }
      } catch (error) {
        failures.push(`${targetAccount}: ${error instanceof Error ? error.message : "Unknown snapshot failure"}`);
      }
    }
    if (failures.length) throw new Error(failures.join(" "));
    return accounts;
  },
};

export const postgresNonRegisteredPortfolioService = {
  getReport: () => postgresPortfolioService.getReport("NON_REGISTERED"),
  create: (draft: PortfolioActivityDraft) => postgresPortfolioService.create("NON_REGISTERED", draft),
  correct: (id: string, draft: PortfolioActivityDraft) => postgresPortfolioService.correct("NON_REGISTERED", id, draft),
  void: (id: string) => postgresPortfolioService.void("NON_REGISTERED", id),
  refreshQuotes: () => postgresPortfolioService.refreshQuotes("NON_REGISTERED"),
};

export const postgresTfsaPortfolioService = {
  getReport: () => postgresPortfolioService.getReport("TFSA"),
  create: (draft: PortfolioActivityDraft) => postgresPortfolioService.create("TFSA", draft),
  correct: (id: string, draft: PortfolioActivityDraft) => postgresPortfolioService.correct("TFSA", id, draft),
  void: (id: string) => postgresPortfolioService.void("TFSA", id),
  refreshQuotes: () => postgresPortfolioService.refreshQuotes("TFSA"),
};

export const postgresRrspWealthsimplePortfolioService = {
  getReport: () => postgresPortfolioService.getReport("RRSP_WEALTHSIMPLE"),
  create: (draft: PortfolioActivityDraft) => postgresPortfolioService.create("RRSP_WEALTHSIMPLE", draft),
  correct: (id: string, draft: PortfolioActivityDraft) => postgresPortfolioService.correct("RRSP_WEALTHSIMPLE", id, draft),
  void: (id: string) => postgresPortfolioService.void("RRSP_WEALTHSIMPLE", id),
  refreshQuotes: () => postgresPortfolioService.refreshQuotes("RRSP_WEALTHSIMPLE"),
};

export const postgresCryptoPortfolioService = {
  getReport: () => postgresPortfolioService.getReport("CRYPTO"),
  create: (draft: PortfolioActivityDraft) => postgresPortfolioService.create("CRYPTO", draft),
  correct: (id: string, draft: PortfolioActivityDraft) => postgresPortfolioService.correct("CRYPTO", id, draft),
  void: (id: string) => postgresPortfolioService.void("CRYPTO", id),
  refreshQuotes: () => postgresPortfolioService.refreshQuotes("CRYPTO"),
};
