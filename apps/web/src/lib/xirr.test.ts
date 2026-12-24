import { describe, expect, it } from "vitest";
import { xirr } from "./xirr";

describe("xirr", () => {
  it("returns zero for a one-year break-even investment", () => {
    expect(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: 100 }])).toBeCloseTo(0, 8);
  });

  it("uses the actual timing of cash flows", () => {
    expect(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: 110 }])).toBeCloseTo(0.1, 6);
  });

  it("requires at least one payment and one positive terminal value", () => {
    expect(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: -10 }])).toBeNull();
  });
});
