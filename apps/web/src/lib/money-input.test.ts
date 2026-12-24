import { describe, expect, it } from "vitest";
import { amountFromCurrencyText, currencyInputText } from "./money-input";

describe("currency input", () => {
  it("treats typed digits as cents from right to left", () => {
    expect(amountFromCurrencyText("1")).toBe(0.01);
    expect(amountFromCurrencyText("12")).toBe(0.12);
    expect(amountFromCurrencyText("1234")).toBe(12.34);
  });

  it("keeps a negative amount", () => {
    expect(amountFromCurrencyText("-1234")).toBe(-12.34);
    expect(currencyInputText(-12.34)).toBe("-12.34");
  });

  it("formats thousands for Canadian currency entry", () => {
    expect(currencyInputText(4244224.42)).toBe("4,244,224.42");
  });
});
