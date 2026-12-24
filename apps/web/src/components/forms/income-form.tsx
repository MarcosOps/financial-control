"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Eraser, PlusCircle } from "lucide-react";
import type { FormsCatalog, IncomeDraft } from "@financial/contracts";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { SectionCard } from "@/components/ui/section-card";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
function todayAsIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${
    String(now.getDate()).padStart(2, "0")
  }`;
}

export function IncomeForm(
  { catalog, onSubmit }: {
    catalog: FormsCatalog;
    onSubmit: (draft: IncomeDraft) => Promise<{ ok: boolean; message: string }>;
  },
) {
  const [date, setDate] = useState(todayAsIsoDate());
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const result = await onSubmit({ date, category, amount });
    setSaving(false);
    setFeedback(result.message);
    if (result.ok) {
      setCategory("");
      setAmount(0);
    }
  }

  function clear() {
    setDate(todayAsIsoDate());
    setCategory("");
    setAmount(0);
    setFeedback("Income fields cleared.");
  }

  return (
    <SectionCard eyebrow="Daily entry" title="Income form">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label>
          <span className="label">Category</span>
          <SearchableListInput
            options={catalog.incomeCategories}
            value={category}
            onValueChange={setCategory}
            ariaLabel="Income category"
            placeholder="Type to search categories"
            required
          />
        </label>
        <label>
          <span className="label">Date</span>
          <DateFilterInput
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        <label>
          <span className="label">Amount (CAD)</span>
          <CurrencyInput
            value={amount}
            onValueChange={setAmount}
            ariaLabel="Income amount in Canadian dollars"
          />
        </label>
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" disabled={saving}>
            <PlusCircle size={16} /> {saving ? "Saving..." : "Submit income"}
          </Button>
          <Button type="button" tone="secondary" onClick={clear}>
            <Eraser size={16} /> Clear
          </Button>
        </div>
        {feedback && (
          <p role="status" className="text-sm leading-6 text-slate-400">
            {feedback}
          </p>
        )}
      </form>
    </SectionCard>
  );
}
