"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

type ListOption = { value: string; label: string };

export function SearchableListInput({
  options,
  value,
  onValueChange,
  ariaLabel,
  placeholder = "Type to search",
  required = false,
  allowCustom = false,
}: {
  options: ListOption[];
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  required?: boolean;
  /** Symbols accept new values; catalog-backed fields must select a known item. */
  allowCustom?: boolean;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ bound: value, text: value });
  const [highlighted, setHighlighted] = useState(0);
  const sorted = useMemo(() => [...options].sort((left, right) => left.label.localeCompare(right.label)), [options]);
  const query = draft.bound === value ? draft.text : value;
  const setQuery = (text: string) => setDraft({ bound: value, text });
  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized ? sorted.filter((option) => `${option.label} ${option.value}`.toLocaleLowerCase().includes(normalized)) : sorted;
  }, [query, sorted]);

  useEffect(() => {
    function closeOnOutside(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        if (!allowCustom) setDraft({ bound: value, text: value });
      }
    }
    document.addEventListener("mousedown", closeOnOutside);
    return () => document.removeEventListener("mousedown", closeOnOutside);
  }, [allowCustom, value]);

  function choose(nextValue: string) {
    onValueChange(nextValue);
    setQuery(nextValue);
    setOpen(false);
    inputRef.current?.focus();
  }

  function clear() {
    onValueChange("");
    setQuery("");
    setOpen(true);
    inputRef.current?.focus();
  }

  return <div ref={rootRef} className="relative">
    <div className="relative">
      <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
      <input
        ref={inputRef}
        className="field pl-9 pr-16"
        value={query}
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open}
        placeholder={placeholder}
        required={required && !value}
        onFocus={() => { setOpen(true); setHighlighted(0); }}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          setHighlighted(0);
          setOpen(true);
          if (allowCustom || next === "") onValueChange(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setHighlighted((current) => Math.min(current + 1, Math.max(visible.length - 1, 0))); }
          if (event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setHighlighted((current) => Math.max(current - 1, 0)); }
          if (event.key === "Escape") { setOpen(false); if (!allowCustom) setQuery(value); }
          if (event.key === "Enter" && open) {
            const option = visible[highlighted];
            if (option) { event.preventDefault(); choose(option.value); }
          }
        }}
        onBlur={() => window.setTimeout(() => { if (!allowCustom) setQuery(value); }, 120)}
      />
      {query ? <button type="button" aria-label="Clear selection" onMouseDown={(event) => event.preventDefault()} onClick={clear} className="absolute right-9 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-100"><X size={15} /></button> : null}
      <button type="button" aria-label="Show options" onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen((current) => !current); inputRef.current?.focus(); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-100"><ChevronDown size={17} /></button>
    </div>
    {open && <div id={listId} role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-700 bg-slate-950 p-1 shadow-2xl shadow-black/50">
      {visible.length ? visible.map((option, index) => <button key={option.value} type="button" role="option" aria-selected={value === option.value} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option.value)} className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${index === highlighted ? "bg-sky-300/15 text-sky-100" : "text-slate-200 hover:bg-slate-800"}`}><span className="font-semibold">{option.label}</span>{option.label !== option.value ? <span className="ml-2 text-xs text-slate-500">{option.value}</span> : null}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matching items.</p>}
    </div>}
  </div>;
}
