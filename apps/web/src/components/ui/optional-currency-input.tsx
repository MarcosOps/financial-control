"use client";

import { amountFromCurrencyText, currencyInputText } from "@/lib/money-input";

/** Currency field for optional filters. An empty field means no bound. */
export function OptionalCurrencyInput({ value, onValueChange, ariaLabel }: { value?: number; onValueChange: (value?: number) => void; ariaLabel: string }) {
  return <input
    className="field text-right"
    aria-label={ariaLabel}
    type="text"
    inputMode="numeric"
    placeholder="0.00"
    value={value === undefined ? "" : currencyInputText(value)}
    onFocus={(event) => event.currentTarget.select()}
    onChange={(event) => {
      const next = event.target.value;
      if (!next) { onValueChange(undefined); return; }
      const amount = amountFromCurrencyText(next);
      onValueChange(amount);
    }}
  />;
}
