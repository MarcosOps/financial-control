import { describe, expect, it } from "vitest";
import type { FormsSnapshot, LedgerEntry } from "@financial/contracts";
import { applyEntryToCalculatedBalances } from "./balance-effects";

const snapshot: FormsSnapshot = {
  cashBalances: [
    { name: "Cash", actual: 100, calculated: 100 },
    { name: "RBC", actual: 20, calculated: 20 },
    { name: "Wealthsimple", actual: 100, calculated: 100 },
  ],
  cardBalances: [
    { name: "RBC", actual: 0, calculated: 0, limit: 1200, closedStatement: null },
    { name: "BMO", actual: 0, calculated: 0, limit: 2500, closedStatement: null },
    { name: "WS VISA", actual: 0, calculated: 0, limit: 8000, closedStatement: null },
  ],
  recentEntries: [],
};

function entry(overrides: Partial<LedgerEntry>): LedgerEntry {
  return {
    id: "entry-1",
    kind: "expense",
    date: "2026-12-14",
    category: "Supermarket",
    subcategory: "Supermarket",
    amount: 25,
    source: "CASH",
    ...overrides,
  };
}

describe("applyEntryToCalculatedBalances", () => {
  it("increases Wealthsimple when income is recorded", () => {
    const result = applyEntryToCalculatedBalances(
      snapshot,
      entry({ kind: "income", amount: 50, source: undefined }),
    );
    expect(result.cashBalances.find((balance) => balance.name === "Wealthsimple")?.calculated).toBe(150);
    expect(result.cashBalances.find((balance) => balance.name === "Cash")?.calculated).toBe(100);
  });

  it("reduces Wealthsimple for a cash expense", () => {
    const result = applyEntryToCalculatedBalances(
      snapshot,
      entry({ amount: 25, source: "CASH" }),
    );
    expect(result.cashBalances.find((balance) => balance.name === "Wealthsimple")?.calculated).toBe(75);
  });

  it("increases the matching card for a credit-card expense", () => {
    const result = applyEntryToCalculatedBalances(
      snapshot,
      entry({ amount: 25, source: "WS_VISA" }),
    );
    expect(result.cardBalances[2].calculated).toBe(25);
    expect(result.cashBalances.find((balance) => balance.name === "Wealthsimple")?.calculated).toBe(100);
  });

  it("applies negative entries as corrections", () => {
    const result = applyEntryToCalculatedBalances(
      snapshot,
      entry({ amount: -25, source: "WS_VISA" }),
    );
    expect(result.cardBalances[2].calculated).toBe(-25);
  });
});
