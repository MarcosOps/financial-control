export type ReportPeriod = { from: string; to: string };

export function previousPeriod(from?: string, to?: string): ReportPeriod | null {
  if (!from || !to) return null;
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (!Number.isFinite(days) || days < 1) return null;
  const previousEnd = new Date(start);
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setUTCDate(previousStart.getUTCDate() - days + 1);
  const iso = (value: Date) => value.toISOString().slice(0, 10);
  return { from: iso(previousStart), to: iso(previousEnd) };
}
