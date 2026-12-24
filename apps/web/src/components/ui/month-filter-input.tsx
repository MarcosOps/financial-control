"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";

type MonthFilterInputProps = Omit<React.ComponentPropsWithoutRef<"input">, "type">;

export function MonthFilterInput({ className = "", ...props }: MonthFilterInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return <div className="date-filter-field"><input ref={inputRef} className={`field date-filter-input ${className}`} type="month" {...props} /><button className="date-filter-button" type="button" aria-label="Open month picker" onClick={() => { const input = inputRef.current; if (input && typeof input.showPicker === "function") input.showPicker(); else input?.focus(); }}><CalendarDays size={18} aria-hidden="true" /></button></div>;
}
