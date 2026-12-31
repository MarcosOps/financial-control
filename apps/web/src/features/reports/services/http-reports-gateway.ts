"use client";

import type { BalanceOfYearsReport, BudgetReport, CashFlowReport, ExpenseComparisonReport, ExpenseReport, ExpenseTimelineReport, IncomeAnalyticReport, IncomeHistoryReport, PropertiesReport, PropertyPositionDraft, PropertyRentalIncomeDraft, ReportsGateway } from "@financial/contracts";

async function response<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Reports service is unavailable.");
  }
  return response.json() as Promise<T>;
}

export const reportsGateway: ReportsGateway = {
  async getExpenseReport(filters) {
    const parameters = new URLSearchParams();
    if (filters.from) parameters.set("from", filters.from);
    if (filters.to) parameters.set("to", filters.to);
    return response<ExpenseReport>(`/api/reports/expenses?${parameters.toString()}`);
  },
  async getExpenseTimeline(filters) {
    const parameters = new URLSearchParams({ from: filters.from, to: filters.to });
    filters.categories.forEach((category) => parameters.append("category", category));
    if (filters.subcategory) parameters.set("subcategory", filters.subcategory);
    return response<ExpenseTimelineReport>(`/api/reports/expense-timeline?${parameters.toString()}`);
  },
  getPropertiesReport(filters) {
    const parameters = new URLSearchParams({ from: filters.from, to: filters.to });
    return response<PropertiesReport>(`/api/reports/properties?${parameters.toString()}`);
  },
  async savePropertyPosition(draft: PropertyPositionDraft) {
    const result = await fetch("/api/reports/properties", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!result.ok) {
      const body = (await result.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not save property valuation.");
    }
  },
  async createPropertyRentalIncome(draft: PropertyRentalIncomeDraft) {
    const result = await fetch("/api/reports/properties", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!result.ok) {
      const body = (await result.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not save property rental income.");
    }
  },
  async correctPropertyRentalIncome(id: string, draft: PropertyRentalIncomeDraft) {
    const result = await fetch(`/api/reports/properties/rental-income/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!result.ok) {
      const body = (await result.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not correct property rental income.");
    }
  },
  async voidPropertyRentalIncome(id: string) {
    const result = await fetch(`/api/reports/properties/rental-income/${id}`, { method: "DELETE" });
    if (!result.ok) {
      const body = (await result.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not delete property rental income.");
    }
  },
  getExpenseComparison(filters) {
    const parameters = new URLSearchParams({ from: filters.from, to: filters.to });
    return response<ExpenseComparisonReport>(`/api/reports/comparison?${parameters.toString()}`);
  },
  getCashFlow(filters) {
    const parameters = new URLSearchParams({ from: filters.from, to: filters.to });
    return response<CashFlowReport>(`/api/reports/cash-flow?${parameters.toString()}`);
  },
  getBudget(month) {
    return response<BudgetReport>(`/api/reports/budget?month=${encodeURIComponent(month)}`);
  },
  async saveAnnualBudgetTarget(draft) {
    const result = await fetch("/api/reports/budget", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!result.ok) {
      const body = (await result.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Could not save annual budget target.");
    }
    await result.json();
  },
  getIncomeAnalytic(year) {
    return response<IncomeAnalyticReport>(`/api/reports/income-analytic?year=${year}`);
  },
  getIncomeHistory() {
    return response<IncomeHistoryReport>("/api/reports/income-history");
  },
  getBalanceOfYears() {
    return response<BalanceOfYearsReport>("/api/reports/balance-of-years");
  },
};
