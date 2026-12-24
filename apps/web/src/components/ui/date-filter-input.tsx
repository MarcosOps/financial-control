"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";

type DateFilterInputProps = Omit<React.ComponentPropsWithoutRef<"input">, "type">;

export function DateFilterInput({ className = "", ...props }: DateFilterInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function openPicker() {
    const input = inputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  }

  return (
    <div className="date-filter-field">
      <input ref={inputRef} className={`field date-filter-input ${className}`} type="date" {...props} />
      <button className="date-filter-button" type="button" aria-label="Open calendar" onClick={openPicker}>
        <CalendarDays size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
