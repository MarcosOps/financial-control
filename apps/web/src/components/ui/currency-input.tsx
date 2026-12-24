"use client";

import { useState } from "react";
import { amountFromCurrencyText, currencyInputText } from "@/lib/money-input";

export function CurrencyInput({
  value,
  onValueChange,
  ariaLabel,
  disabled = false,
  onBlur,
}: {
  value: number;
  onValueChange: (value: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  onBlur?: () => void;
}) {
  const [negativeZero, setNegativeZero] = useState(false);

  function handleChange(text: string) {
    const nextValue = amountFromCurrencyText(text, negativeZero);
    if (nextValue !== 0) setNegativeZero(false);
    onValueChange(nextValue);
  }

  function toggleSign() {
    if (value === 0) {
      setNegativeZero((current) => !current);
      return;
    }
    onValueChange(-value);
  }

  return (
    <input
      className={`field text-right ${value < 0 || negativeZero ? "text-rose-300" : ""}`}
      aria-label={ariaLabel}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={currencyInputText(value, negativeZero)}
      disabled={disabled}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key === "-") {
          event.preventDefault();
          toggleSign();
        }
      }}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}
