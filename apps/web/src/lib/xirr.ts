export type DatedCashFlow = {
  date: string;
  amount: number;
};

function daysBetween(start: string, end: string) {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
}

/**
 * Annual money-weighted return for irregular cash flows, equivalent to Excel XIRR.
 * Payments are negative; distributions and the current terminal value are positive.
 */
export function xirr(flows: DatedCashFlow[]): number | null {
  const valid = flows.filter((flow) => Number.isFinite(flow.amount) && flow.amount !== 0 && /^\d{4}-\d{2}-\d{2}$/.test(flow.date)).sort((left, right) => left.date.localeCompare(right.date));
  if (valid.length < 2 || !valid.some((flow) => flow.amount < 0) || !valid.some((flow) => flow.amount > 0)) return null;
  const start = valid[0].date;
  const npv = (rate: number) => valid.reduce((total, flow) => total + flow.amount / Math.pow(1 + rate, daysBetween(start, flow.date) / 365), 0);
  const derivative = (rate: number) => valid.reduce((total, flow) => {
    const exponent = daysBetween(start, flow.date) / 365;
    return total - (exponent * flow.amount) / Math.pow(1 + rate, exponent + 1);
  }, 0);

  let rate = 0.1;
  for (let iteration = 0; iteration < 100; iteration += 1) {
    const value = npv(rate);
    if (Math.abs(value) < 0.000001) return rate;
    const slope = derivative(rate);
    if (!Number.isFinite(slope) || Math.abs(slope) < 0.0000000001) break;
    const next = rate - value / slope;
    if (!Number.isFinite(next) || next <= -0.999999 || next > 1_000_000) break;
    if (Math.abs(next - rate) < 0.0000000001) return next;
    rate = next;
  }

  let lower = -0.999999;
  let upper = 1;
  let lowerValue = npv(lower);
  let upperValue = npv(upper);
  while (Math.sign(lowerValue) === Math.sign(upperValue) && upper < 1_000_000) {
    upper *= 2;
    upperValue = npv(upper);
  }
  if (Math.sign(lowerValue) === Math.sign(upperValue)) return null;
  for (let iteration = 0; iteration < 200; iteration += 1) {
    const middle = (lower + upper) / 2;
    const middleValue = npv(middle);
    if (Math.abs(middleValue) < 0.000001) return middle;
    if (Math.sign(lowerValue) === Math.sign(middleValue)) {
      lower = middle;
      lowerValue = middleValue;
    } else {
      upper = middle;
      upperValue = middleValue;
    }
  }
  return (lower + upper) / 2;
}
