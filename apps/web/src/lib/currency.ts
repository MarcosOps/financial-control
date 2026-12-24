export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatSignedCurrency(value: number) {
  const magnitude = formatCurrency(Math.abs(value));
  if (value > 0) return `+${magnitude}`;
  if (value < 0) return `-${magnitude}`;
  return magnitude;
}

export function moneyTone(value: number, defaultTone: string) {
  return value < 0 ? "text-rose-300" : defaultTone;
}
