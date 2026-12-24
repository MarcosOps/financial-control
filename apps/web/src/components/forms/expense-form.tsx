"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Eraser, Send } from "lucide-react";
import type {
  ExpenseDraft,
  FormsCatalog,
  PaymentSource,
} from "@financial/contracts";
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

export function ExpenseForm({ catalog, onSubmit }: {
  catalog: FormsCatalog;
  onSubmit: (draft: ExpenseDraft) => Promise<{ ok: boolean; message: string }>;
}) {
  const [source, setSource] = useState<PaymentSource>("CASH");
  const [date, setDate] = useState(todayAsIsoDate());
  const [subcategory, setSubcategory] = useState("");
  const [amount, setAmount] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const result = await onSubmit({
      source,
      date,
      subcategory,
      amount,
    });
    setSaving(false);
    setFeedback(result.message);
    if (result.ok) {
      setSubcategory("");
      setAmount(0);
    }
  }

  function clear() {
    setSubcategory("");
    setAmount(0);
    setDate(todayAsIsoDate());
    setFeedback("Expense fields cleared.");
  }

  function changeSource(nextSource: PaymentSource) {
    setSource(nextSource);
  }

  return (
    <SectionCard eyebrow="Daily entry" title="Expenses form">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="label">Payment source</span>
            <SearchableListInput
              options={catalog.paymentMethods}
              value={source}
              onValueChange={(value) => changeSource(value as PaymentSource)}
              ariaLabel="Expense payment source"
              placeholder="Choose payment source"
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
        </div>
        <label>
          <span className="label">Subcategory</span>
          <SearchableListInput
            options={catalog.expenseCategories}
            value={subcategory}
            onValueChange={setSubcategory}
            ariaLabel="Expense subcategory"
            placeholder="Type to search subcategories"
            required
          />
        </label>
        <label>
          <span className="label">Amount (CAD)</span>
          <CurrencyInput
            value={amount}
            onValueChange={setAmount}
            ariaLabel="Expense amount in Canadian dollars"
          />
        </label>
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" disabled={saving}>
            <Send size={16} /> {saving ? "Saving..." : "Submit expense"}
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
