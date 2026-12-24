"use client";

import { Button } from "@/components/ui/button";
import { DateFilterInput } from "@/components/ui/date-filter-input";

export function ReportPeriodFields({
  from,
  to,
  onFromChange,
  onToChange,
  onCurrentMonth,
  quickPeriodLabel = "Current month",
  onApply,
  applyDisabled = false,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onCurrentMonth: () => void;
  quickPeriodLabel?: string;
  onApply?: () => void;
  applyDisabled?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto]">
      <label><span className="label">From</span><DateFilterInput value={from} onChange={(event) => onFromChange(event.target.value)} /></label>
      <label><span className="label">To</span><DateFilterInput value={to} onChange={(event) => onToChange(event.target.value)} /></label>
      {onApply && <div className="flex items-end"><Button type="button" onClick={onApply} disabled={applyDisabled}>Apply period</Button></div>}
      <div className="flex items-end"><Button type="button" tone="secondary" onClick={onCurrentMonth}>{quickPeriodLabel}</Button></div>
    </div>
  );
}
