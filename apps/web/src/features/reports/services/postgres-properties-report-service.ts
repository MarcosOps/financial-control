import type { PropertiesReport, PropertyReportItem, PropertyReportPeriodPoint, PropertyPositionDraft } from "@financial/contracts";
import { getPostgres } from "@/lib/postgres";
import { xirr, type DatedCashFlow } from "@/lib/xirr";

type PropertyTotalRow = {
  code: string;
  name: string;
  cost_kind: "mortgage" | "property_expense";
  period_cents: string;
  lifetime_cents: string;
  entry_count: string;
};

type PeriodRow = {
  period: string;
  name: string;
  cost_kind: "mortgage" | "property_expense";
  total_cents: string;
};

type ValuationRow = {
  code: string;
  value_cents: string;
  valuation_date: string;
};

type PurchaseValueRow = {
  code: string;
  purchase_value_cents: string;
};

type PropertyCashFlowRow = {
  code: string;
  entry_date: string;
  amount_cents: string;
};

function dollars(cents: string) {
  return Number(cents) / 100;
}

function periodPoints(rows: PeriodRow[], propertyNames: string[]): PropertyReportPeriodPoint[] {
  const points = new Map<string, PropertyReportPeriodPoint>();
  for (const row of rows) {
    const point = points.get(row.period) ?? {
      period: row.period,
      total: 0,
      values: Object.fromEntries(propertyNames.map((name) => [name, 0])),
      mortgage: 0,
      mortgageValues: Object.fromEntries(propertyNames.map((name) => [name, 0])),
      expenses: 0,
      expenseValues: Object.fromEntries(propertyNames.map((name) => [name, 0])),
    };
    const amount = dollars(row.total_cents);
    point.values[row.name] += amount;
    point.total += amount;
    if (row.cost_kind === "mortgage") {
      point.mortgageValues[row.name] += amount;
      point.mortgage += amount;
    } else {
      point.expenseValues[row.name] += amount;
      point.expenses += amount;
    }
    points.set(row.period, point);
  }
  return [...points.values()];
}

export const postgresPropertiesReportService = {
  async savePosition(draft: PropertyPositionDraft) {
    const valueCents = Math.round(draft.value * 100);
    const purchaseCents = Math.round(draft.purchaseValue * 100);
    if (!Number.isFinite(valueCents) || valueCents < 0 || !Number.isFinite(purchaseCents) || purchaseCents < 0) throw new Error("Property value and purchase value must be zero or greater.");
    const client = await getPostgres().connect();
    try {
      await client.query("BEGIN");
      const property = await client.query<{ id: string }>("SELECT id FROM properties WHERE code = $1 AND active = TRUE", [draft.propertyCode]);
      const propertyId = property.rows[0]?.id;
      if (!propertyId) throw new Error("Property was not found.");
      await client.query("INSERT INTO property_valuations (property_id, valuation_date, value_cents, valuation_kind) VALUES ($1, $2::date, $3, 'manual') ON CONFLICT (property_id, valuation_date) DO UPDATE SET value_cents = EXCLUDED.value_cents, valuation_kind = EXCLUDED.valuation_kind", [propertyId, draft.date, valueCents]);
      await client.query("INSERT INTO property_purchase_values (property_id, purchase_value_cents) VALUES ($1, $2) ON CONFLICT (property_id) DO UPDATE SET purchase_value_cents = EXCLUDED.purchase_value_cents, updated_at = NOW()", [propertyId, purchaseCents]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
  async getReport(filters: { from: string; to: string }): Promise<PropertiesReport> {
    const database = getPostgres();
    const [totalsResult, annualResult, monthlyResult, valuationResult, purchaseValueResult, cashFlowResult] = await Promise.all([
      database.query<PropertyTotalRow>(`
        SELECT property.code, property.name, mapping.cost_kind,
          COALESCE(SUM(entry.amount_cents) FILTER (WHERE entry.entry_date >= $1::date AND entry.entry_date <= $2::date), 0) AS period_cents,
          COALESCE(SUM(entry.amount_cents), 0) AS lifetime_cents,
          COUNT(entry.id) FILTER (WHERE entry.entry_date >= $1::date AND entry.entry_date <= $2::date) AS entry_count
        FROM properties property
        JOIN property_category_mappings mapping ON mapping.property_id = property.id
        LEFT JOIN report_transactions entry ON entry.category_id = mapping.category_id AND entry.entry_kind = 'expense'
        WHERE property.active = TRUE
        GROUP BY property.code, property.name, mapping.cost_kind
        ORDER BY property.name, mapping.cost_kind
      `, [filters.from, filters.to]),
      database.query<PeriodRow>(`
        SELECT to_char(date_trunc('year', entry.entry_date), 'YYYY') AS period, property.name, mapping.cost_kind,
          SUM(entry.amount_cents) AS total_cents
        FROM report_transactions entry
        JOIN property_category_mappings mapping ON mapping.category_id = entry.category_id
        JOIN properties property ON property.id = mapping.property_id
        WHERE entry.entry_kind = 'expense'
          AND entry.entry_date >= $1::date AND entry.entry_date <= $2::date
          AND property.active = TRUE
        GROUP BY date_trunc('year', entry.entry_date), property.name, mapping.cost_kind
        ORDER BY period, property.name
      `, [filters.from, filters.to]),
      database.query<PeriodRow>(`
        SELECT to_char(date_trunc('month', entry.entry_date), 'YYYY-MM') AS period, property.name, mapping.cost_kind,
          SUM(entry.amount_cents) AS total_cents
        FROM report_transactions entry
        JOIN property_category_mappings mapping ON mapping.category_id = entry.category_id
        JOIN properties property ON property.id = mapping.property_id
        WHERE entry.entry_kind = 'expense'
          AND entry.entry_date >= $1::date AND entry.entry_date <= $2::date
          AND property.active = TRUE
        GROUP BY date_trunc('month', entry.entry_date), property.name, mapping.cost_kind
        ORDER BY period, property.name
      `, [filters.from, filters.to]),
      database.query<ValuationRow>(`
        SELECT DISTINCT ON (property.id) property.code, valuation.value_cents, valuation.valuation_date::text
        FROM properties property
        JOIN property_valuations valuation ON valuation.property_id = property.id
        WHERE property.active = TRUE
        ORDER BY property.id, valuation.valuation_date DESC, valuation.created_at DESC
      `),
      database.query<PurchaseValueRow>(`
        SELECT property.code, purchase.purchase_value_cents
        FROM properties property
        JOIN property_purchase_values purchase ON purchase.property_id = property.id
        WHERE property.active = TRUE
      `),
      database.query<PropertyCashFlowRow>(`
        SELECT property.code, entry.entry_date::text, entry.amount_cents
        FROM report_transactions entry
        JOIN property_category_mappings mapping ON mapping.category_id = entry.category_id
        JOIN properties property ON property.id = mapping.property_id
        WHERE entry.entry_kind = 'expense'
          AND property.active = TRUE
        ORDER BY property.code, entry.entry_date, entry.id
      `),
    ]);

    const valuations = new Map(valuationResult.rows.map((row) => [row.code, {
      value: dollars(row.value_cents),
      date: row.valuation_date,
    }]));
    const purchaseValues = new Map(purchaseValueResult.rows.map((row) => [row.code, dollars(row.purchase_value_cents)]));
    const propertyCashFlows = new Map<string, DatedCashFlow[]>();
    for (const row of cashFlowResult.rows) {
      const flows = propertyCashFlows.get(row.code) ?? [];
      flows.push({ date: row.entry_date, amount: -dollars(row.amount_cents) });
      propertyCashFlows.set(row.code, flows);
    }
    const items = new Map<string, PropertyReportItem>();
    for (const row of totalsResult.rows) {
      const item = items.get(row.code) ?? {
        code: row.code,
        name: row.name,
        mortgage: 0,
        expenses: 0,
        total: 0,
        lifetimeMortgage: 0,
        lifetimeExpenses: 0,
        lifetimePaid: 0,
        entryCount: 0,
        reportedValue: valuations.get(row.code)?.value ?? null,
        valuationDate: valuations.get(row.code)?.date ?? null,
        purchaseValue: purchaseValues.get(row.code) ?? null,
        mortgageBalance: null,
        mortgageBalanceDate: null,
        equity: null,
        marketGain: null,
        cashResultIfSold: null,
        annualizedReturn: null,
      };
      const period = dollars(row.period_cents);
      item.total += period;
      item.lifetimePaid += dollars(row.lifetime_cents);
      item.entryCount += Number(row.entry_count);
      if (row.cost_kind === "mortgage") {
        item.mortgage += period;
        item.lifetimeMortgage += dollars(row.lifetime_cents);
      } else {
        item.expenses += period;
        item.lifetimeExpenses += dollars(row.lifetime_cents);
      }
      items.set(row.code, item);
    }

    const properties = [...items.values()].map((item) => {
      const purchaseValue = purchaseValues.get(item.code);
      const mortgageBalance = purchaseValue === undefined ? null : Math.max(purchaseValue - item.lifetimeMortgage, 0);
      const mortgageBalanceDate = mortgageBalance === null ? null : item.valuationDate;
      const equity = item.reportedValue === null || mortgageBalance === null ? null : item.reportedValue - mortgageBalance;
      const marketGain = item.reportedValue === null || purchaseValue === undefined ? null : item.reportedValue - purchaseValue;
      const cashResultIfSold = equity === null ? null : equity - item.lifetimePaid;
      const annualizedReturn = equity === null || !item.valuationDate ? null : xirr([
        ...(propertyCashFlows.get(item.code) ?? []),
        { date: item.valuationDate, amount: equity },
      ]);
      return {
        ...item,
        purchaseValue: purchaseValue ?? null,
        mortgageBalance,
        mortgageBalanceDate,
        equity,
        marketGain,
        cashResultIfSold,
        annualizedReturn,
      };
    }).sort((left, right) => right.total - left.total || left.name.localeCompare(right.name));
    const names = properties.map((item) => item.name);
    const terminalPropertyFlows = properties.flatMap((item) => item.equity === null || !item.valuationDate ? [] : [{ date: item.valuationDate, amount: item.equity }]);
    return {
      from: filters.from,
      to: filters.to,
      total: properties.reduce((sum, item) => sum + item.total, 0),
      entryCount: properties.reduce((sum, item) => sum + item.entryCount, 0),
      lifetimeCashPaid: properties.reduce((sum, item) => sum + item.lifetimePaid, 0),
      portfolioAnnualizedReturn: xirr([...cashFlowResult.rows.map((row) => ({ date: row.entry_date, amount: -dollars(row.amount_cents) })), ...terminalPropertyFlows]),
      properties,
      annual: periodPoints(annualResult.rows, names),
      monthly: periodPoints(monthlyResult.rows, names),
    };
  },
};
