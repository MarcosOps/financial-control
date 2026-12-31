export type PaymentSource = string;

export type EntryKind = "expense" | "income";

export interface CatalogOption {
  value: string;
  label: string;
}

export interface SubcategoryOption extends CatalogOption {
  categoryValue: string;
  categoryLabel: string;
}

export interface PaymentMethod extends CatalogOption {
  value: PaymentSource;
  kind: "cash" | "card";
}

export type CategoryKind = "expense" | "income";

export interface FormsCatalog {
  paymentMethods: PaymentMethod[];
  expenseCategories: SubcategoryOption[];
  incomeCategories: CatalogOption[];
  expenseParentCategories: CatalogOption[];
}

export interface ExpenseDraft {
  source: PaymentSource;
  date: string;
  subcategory: string;
  amount: number;
}

export interface IncomeDraft {
  date: string;
  category: string;
  amount: number;
}

export interface LedgerEntry {
  id: string;
  kind: EntryKind;
  date: string;
  category: string;
  subcategory?: string;
  amount: number;
  source?: PaymentSource;
  reconciled?: boolean;
}

export interface FormsMutationResult {
  entry: LedgerEntry;
  snapshot: FormsSnapshot;
}

export interface CashBalance {
  name: string;
  actual: number;
  calculated: number;
}

export interface CardBalance extends CashBalance {
  limit: number;
  closedStatement: number | null;
}

export interface FormsSnapshot {
  cashBalances: CashBalance[];
  cardBalances: CardBalance[];
  recentEntries: LedgerEntry[];
}

export interface LedgerFilters {
  from?: string;
  to?: string;
  category?: string;
  subcategory?: string;
  source?: PaymentSource;
  paid?: "pg" | "not_pg";
  minAmount?: number;
  maxAmount?: number;
}

export interface LedgerPageData {
  entries: LedgerEntry[];
  count: number;
  total: number;
}

export interface ExpenseReportRow {
  label: string;
  total: number;
  count: number;
}

export interface ExpenseSubcategoryReportRow extends ExpenseReportRow {
  category: string;
}

export interface ExpenseReport {
  total: number;
  count: number;
  previousTotal: number | null;
  categories: ExpenseReportRow[];
  subcategories: ExpenseSubcategoryReportRow[];
  sources: ExpenseReportRow[];
}

export interface ExpenseTimelinePoint {
  month: string;
  total: number;
  count: number;
}

export interface ExpenseTimelineReport {
  from: string;
  to: string;
  total: number;
  count: number;
  points: ExpenseTimelinePoint[];
}

export interface PropertyReportItem {
  code: string;
  name: string;
  mortgage: number;
  expenses: number;
  total: number;
  lifetimeMortgage: number;
  lifetimeExpenses: number;
  lifetimePaid: number;
  rentalIncome: number;
  lifetimeRentalIncome: number;
  netCashInvested: number;
  propertyCashReserve: number;
  entryCount: number;
  reportedValue: number | null;
  valuationDate: string | null;
  purchaseValue: number | null;
  mortgageBalance: number | null;
  mortgageBalanceDate: string | null;
  equity: number | null;
  marketGain: number | null;
  cashResultIfSold: number | null;
  annualizedReturn: number | null;
}

export interface PropertyReportPeriodPoint {
  period: string;
  total: number;
  values: Record<string, number>;
  mortgage: number;
  mortgageValues: Record<string, number>;
  expenses: number;
  expenseValues: Record<string, number>;
}

export interface PropertiesReport {
  from: string;
  to: string;
  total: number;
  entryCount: number;
  lifetimeCashPaid: number;
  rentalIncome: number;
  lifetimeRentalIncome: number;
  netCashInvested: number;
  portfolioAnnualizedReturn: number | null;
  properties: PropertyReportItem[];
  annual: PropertyReportPeriodPoint[];
  monthly: PropertyReportPeriodPoint[];
  rentalIncomeEntries: PropertyRentalIncomeEntry[];
}

export interface PropertyPositionDraft {
  propertyCode: string;
  date: string;
  value: number;
  purchaseValue: number;
}

export interface PropertyRentalIncomeEntry {
  id: string;
  propertyCode: string;
  propertyName: string;
  date: string;
  amount: number;
  description?: string;
}

export interface PropertyRentalIncomeDraft {
  propertyCode: string;
  date: string;
  amount: number;
  description?: string;
}

export interface ReportPeriodSummary {
  from: string;
  to: string;
  total: number;
  count: number;
}

export interface ExpenseComparisonRow {
  label: string;
  currentTotal: number;
  previousTotal: number;
  difference: number;
  changePercent: number | null;
  currentCount: number;
  previousCount: number;
}

export interface ExpenseComparisonSubcategoryRow extends ExpenseComparisonRow {
  category: string;
}

export interface ExpenseComparisonReport {
  current: ReportPeriodSummary;
  previous: ReportPeriodSummary;
  categories: ExpenseComparisonRow[];
  subcategories: ExpenseComparisonSubcategoryRow[];
}

export interface CashFlowMonth {
  month: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number | null;
  incomeCount: number;
  expenseCount: number;
}

export interface CashFlowReport {
  from: string;
  to: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number | null;
  incomeCount: number;
  expenseCount: number;
  months: CashFlowMonth[];
}

export interface BudgetCategoryRow {
  category: string;
  target: number | null;
  actual: number;
  remaining: number | null;
  usedPercent: number | null;
  count: number;
}

export interface BudgetReport {
  month: string;
  income: number;
  expenseTotal: number;
  net: number;
  targetTotal: number;
  targetedActual: number;
  remainingTotal: number;
  unbudgetedActual: number;
  categories: BudgetCategoryRow[];
}

export interface IncomeAnalyticMonth {
  month: string;
  total: number;
  byCategory: Record<string, number>;
}

export interface IncomeAnalyticReport {
  year: number;
  total: number;
  salaryTotal: number;
  extraTotal: number;
  categories: string[];
  months: IncomeAnalyticMonth[];
}

export interface IncomeHistoryYear {
  year: number;
  months: number[];
  source: "excel_history" | "historical_import" | "ledger";
}

export interface IncomeHistoryReport {
  years: IncomeHistoryYear[];
}

export interface BalanceOfYearsItem {
  year: number;
  income: number;
  savings: number;
  expenseTotal: number;
  incomeGrowthPercent: number | null;
  expensesByCategory: Record<string, number>;
  incomeSource: "excel_history" | "historical_import" | "ledger";
  expensesSource: "excel_history" | "historical_import" | "ledger";
  savingsSource: "legacy_budget" | "registered_contributions";
}

export interface BalanceOfYearsReport {
  years: BalanceOfYearsItem[];
  categories: string[];
  averageIncomeGrowthPercent: number | null;
  historyThroughYear: number;
}

export interface DashboardInvestmentItem {
  name: string;
  bookCost: number;
  marketValue: number;
  totalReturn: number;
  netCapitalInvested?: number;
  lifetimePerformance?: number;
}

export interface DashboardInvestmentHistoryItem {
  year: number;
  nonRegistered: number;
  tfsa: number;
  rrspWealthsimple: number;
  groupRrsp: number;
  crypto: number;
  total: number;
  growthPercent: number | null;
}

export interface DashboardAccountPerformanceValue {
  annualNetDeposited: number;
  netDeposited: number;
  closingValue: number;
}

export interface DashboardAccountPerformanceHistoryItem {
  year: number;
  accounts: {
    nonRegistered: DashboardAccountPerformanceValue;
    tfsa: DashboardAccountPerformanceValue;
    rrspWealthsimple: DashboardAccountPerformanceValue;
    groupRrsp: DashboardAccountPerformanceValue;
    crypto: DashboardAccountPerformanceValue;
  };
}

export interface DashboardReport {
  asOf: string;
  year: number;
  netWorth: number;
  calculatedCash: number;
  calculatedCardDebt: number;
  investmentsValue: number;
  propertiesReportedValue: number;
  propertiesMortgageDebt: number;
  propertiesEquity: number;
  propertiesPositionComplete: boolean;
  investmentsCapitalBase: number;
  propertiesCapitalBase: number;
  investmentsLifetimeGain: number;
  propertiesMarketGain: number;
  propertiesNetCashResult: number;
  portfolioCapitalBase: number;
  totalPortfolioGain: number;
  totalPortfolioReturnPercent: number | null;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number | null;
  annualTopExpenses: ExpenseReportRow[];
  monthlyTopExpenses: ExpenseReportRow[];
  expenseCategories: ExpenseReportRow[];
  expenseSubcategories: ExpenseSubcategoryReportRow[];
  investments: DashboardInvestmentItem[];
  investmentHistory: DashboardInvestmentHistoryItem[];
  accountPerformanceHistory: DashboardAccountPerformanceHistoryItem[];
  dividends: DashboardInvestmentItem[];
  cashBalances: CashBalance[];
  cardBalances: CardBalance[];
}

export interface ReportsGateway {
  getExpenseReport(filters: Pick<LedgerFilters, "from" | "to">): Promise<ExpenseReport>;
  getExpenseTimeline(filters: Required<Pick<LedgerFilters, "from" | "to">> & { categories: string[]; subcategory?: string }): Promise<ExpenseTimelineReport>;
  getPropertiesReport(filters: Required<Pick<LedgerFilters, "from" | "to">>): Promise<PropertiesReport>;
  savePropertyPosition(draft: PropertyPositionDraft): Promise<void>;
  createPropertyRentalIncome(draft: PropertyRentalIncomeDraft): Promise<void>;
  correctPropertyRentalIncome(id: string, draft: PropertyRentalIncomeDraft): Promise<void>;
  voidPropertyRentalIncome(id: string): Promise<void>;
  getExpenseComparison(filters: Required<Pick<LedgerFilters, "from" | "to">>): Promise<ExpenseComparisonReport>;
  getCashFlow(filters: Required<Pick<LedgerFilters, "from" | "to">>): Promise<CashFlowReport>;
  getBudget(month: string): Promise<BudgetReport>;
  saveAnnualBudgetTarget(draft: { year: number; category: string; amount: number }): Promise<void>;
  getIncomeAnalytic(year: number): Promise<IncomeAnalyticReport>;
  getIncomeHistory(): Promise<IncomeHistoryReport>;
  getBalanceOfYears(): Promise<BalanceOfYearsReport>;
}

export interface ReconciliationCandidate {
  id: string;
  date: string;
  category: string;
  subcategory: string;
  amount: number;
}

export interface ReconciliationLine {
  id: string;
  lineNumber: number;
  transactionDate: string | null;
  postDate: string | null;
  type: string | null;
  details: string;
  amount: number;
  currency: string | null;
  matchedEntry?: ReconciliationCandidate;
  candidates: ReconciliationCandidate[];
  otherSourceMatches: string[];
}

export interface ReconciliationBatch {
  id: string;
  filename: string;
  source: PaymentSource;
  importedAt: string;
  importedTotal: number;
  reconciledCount: number;
  reconciledTotal: number;
  lines: ReconciliationLine[];
}

export interface LedgerGateway {
  getExpenses(filters: LedgerFilters): Promise<LedgerPageData>;
  getIncome(filters: LedgerFilters): Promise<LedgerPageData>;
  voidEntry(id: string): Promise<void>;
  correctExpense(id: string, draft: ExpenseDraft): Promise<void>;
  correctIncome(id: string, draft: IncomeDraft): Promise<void>;
}

export type BalanceKind = "cash" | "card";

export interface FormsGateway {
  getSnapshot(): Promise<FormsSnapshot>;
  createExpense(draft: ExpenseDraft): Promise<FormsMutationResult>;
  createIncome(draft: IncomeDraft): Promise<FormsMutationResult>;
  updateActualBalance(
    kind: BalanceKind,
    name: string,
    actual: number,
  ): Promise<FormsSnapshot>;
  updateClosedStatement(name: string, closedStatement: number): Promise<FormsSnapshot>;
}

export interface CashTransferDraft {
  from: string;
  to: string;
  date: string;
  amount: number;
}

export interface InvestmentTradeBalance {
  account: InvestmentCashTransferAccount;
  name: string;
  availableToTrade: number;
}

export type InvestmentCashTransferAccount = "NON_REGISTERED" | "TFSA" | "RRSP_WEALTHSIMPLE" | "CRYPTO";
export type InvestmentCashRealizationKind = "DIVIDEND" | "SALE_PROCEEDS" | "OTHER";

export interface InvestmentCashTransferDraft {
  account: InvestmentCashTransferAccount;
  date: string;
  amount: number;
  realizationKind: InvestmentCashRealizationKind;
}

export interface RegisteredSavingsDraft {
  date: string;
  account: "TFSA" | "RRSP";
  direction: "contribution" | "withdrawal";
  amount: number;
  realizationKind?: InvestmentCashRealizationKind;
}

export type DividendAccountCode = "TFSA" | "RRSP_WEALTHSIMPLE" | "NON_REGISTERED";

export interface DividendAccountOption {
  value: DividendAccountCode;
  label: string;
}

export interface DividendDraft {
  date: string;
  account: DividendAccountCode;
  symbol: string;
  amount: number;
}

export interface DividendEntry {
  id: string;
  date: string;
  account: DividendAccountCode;
  symbol: string;
  securityName?: string;
  amount: number;
  source: "manual" | "wealthsimple_import";
}

export interface DividendReport {
  accounts: DividendAccountOption[];
  entries: DividendEntry[];
}

export interface DividendsGateway {
  getReport(): Promise<DividendReport>;
  create(draft: DividendDraft): Promise<DividendEntry>;
  correct(id: string, draft: DividendDraft): Promise<DividendEntry>;
  void(id: string): Promise<void>;
}

export interface GroupRrspUpdateDraft {
  date: string;
  totalPurchased: number;
  investmentReturn: number;
}

export interface GroupRrspEntry {
  id: string;
  date: string;
  totalPurchased: number;
  investmentReturn: number;
  accountValue: number;
  source: "manual" | "excel_retirement_import";
}

export interface GroupRrspSummary {
  accountValue: number;
  totalPurchased: number;
  investmentReturn: number;
  investmentReturnPercent: number;
}

export interface GroupRrspReport {
  summary: GroupRrspSummary;
  entries: GroupRrspEntry[];
}

export interface GroupRrspGateway {
  getReport(): Promise<GroupRrspReport>;
  createUpdate(draft: GroupRrspUpdateDraft): Promise<GroupRrspReport>;
  correct(id: string, draft: GroupRrspUpdateDraft): Promise<GroupRrspReport>;
  void(id: string): Promise<void>;
}

export type InvestmentActivityKind = "BUY" | "SELL" | "FEE" | "TAX" | "RETURN_OF_CAPITAL" | "NON_CASH_DISTRIBUTION" | "STOCK_DIVIDEND" | "CORPORATE_ACTION" | "CASH_MOVEMENT" | "OTHER";

export interface PortfolioActivityDraft {
  date: string;
  kind: "BUY" | "SELL";
  symbol: string;
  securityName: string;
  quantity: number;
  unitPrice: number;
  commission: number;
}

export interface PortfolioActivity {
  id: string;
  date: string;
  kind: InvestmentActivityKind;
  symbol?: string;
  securityName?: string;
  quantity?: number;
  unitPrice?: number;
  commission: number;
  cashAmount: number;
  description?: string;
  source: "manual" | "wealthsimple_import" | "excel_import";
}

export interface PortfolioPosition {
  symbol: string;
  securityName?: string;
  firstBuyDate?: string;
  shares: number;
  averagePurchased: number;
  livePrice?: number;
  livePriceCad?: number;
  quoteCurrency?: string;
  totalPurchased: number;
  bookCost: number;
  marketValue?: number;
  allocation?: number;
  returnAmount?: number;
  returnPercent?: number;
  dividends: number;
  dividendPercent?: number;
  valueWithDividends?: number;
  totalReturnPercent?: number;
  annualGrowthPercent?: number;
}

export interface PortfolioSnapshot {
  date: string;
  marketValue: number;
  bookCost: number;
  dividends: number;
  quoteCoverage: number;
}

export interface PortfolioDividend {
  date: string;
  symbol: string;
  amount: number;
}

export interface PortfolioSummary {
  bookCost: number;
  marketValue?: number;
  netCapitalInvested: number;
  lifetimePerformance?: number;
  availableToTrade: number;
  dividends: number;
  feesPaid: number;
  taxPaid: number;
  totalReturn?: number;
  totalReturnPercent?: number;
  positionsWithQuotes: number;
  activePositions: number;
  quoteUpdatedAt?: string;
}

export interface PortfolioReport {
  account: "NON_REGISTERED" | "TFSA" | "RRSP_WEALTHSIMPLE" | "CRYPTO";
  summary: PortfolioSummary;
  positions: PortfolioPosition[];
  activities: PortfolioActivity[];
  snapshots: PortfolioSnapshot[];
  dividendEntries: PortfolioDividend[];
  quoteWarnings?: string[];
}

export interface PortfolioGateway {
  getNonRegisteredReport(): Promise<PortfolioReport>;
  createNonRegisteredActivity(draft: PortfolioActivityDraft): Promise<PortfolioReport>;
  correctNonRegisteredActivity(id: string, draft: PortfolioActivityDraft): Promise<PortfolioReport>;
  voidNonRegisteredActivity(id: string): Promise<void>;
  refreshNonRegisteredQuotes(): Promise<PortfolioReport>;
}

export interface AccountTransfer {
  id: string;
  date: string;
  from: string;
  to: string;
  amount: number;
  kind: "manual" | "reconciliation_payment" | "investment_contribution" | "investment_withdrawal";
  detail?: string;
}

export interface FormsCatalogGateway {
  getFormsCatalog(): Promise<FormsCatalog>;
  addParentCategory(kind: CategoryKind, label: string): Promise<FormsCatalog>;
  renameParentCategory(kind: CategoryKind, value: string, label: string): Promise<FormsCatalog>;
  removeParentCategory(kind: CategoryKind, value: string): Promise<FormsCatalog>;
  addSubcategory(
    kind: CategoryKind,
    label: string,
    parentValue: string,
  ): Promise<FormsCatalog>;
  renameSubcategory(kind: CategoryKind, value: string, label: string): Promise<FormsCatalog>;
  moveSubcategory(
    kind: CategoryKind,
    value: string,
    parentValue: string,
  ): Promise<FormsCatalog>;
  removeSubcategory(kind: CategoryKind, value: string): Promise<FormsCatalog>;
  addIncomeCategory(label: string): Promise<FormsCatalog>;
  renameIncomeCategory(value: string, label: string): Promise<FormsCatalog>;
  removeIncomeCategory(value: string): Promise<FormsCatalog>;
}
