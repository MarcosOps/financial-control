export function amountFromCurrencyText(text: string, negativeFallback = false) {
  const centsText = text.replace(/\D/g, "");
  const cents = Number(centsText || "0");
  const amount = cents / 100;
  const isNegative = text.includes("-") || negativeFallback;
  return isNegative ? -amount : amount;
}

export function currencyInputText(amount: number, negativeZero = false) {
  const sign = amount < 0 || (amount === 0 && negativeZero) ? "-" : "";
  const formatted = new Intl.NumberFormat("en-CA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return `${sign}${formatted}`;
}
