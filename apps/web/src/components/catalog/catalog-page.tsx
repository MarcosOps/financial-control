"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import type {
  CatalogOption,
  CategoryKind,
  FormsCatalog,
  SubcategoryOption,
} from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { formsCatalogGateway } from "@/features/catalog/services/http-forms-catalog-gateway";

function EditableLabel({ value, entity, onSave }: {
  value: string;
  entity: string;
  onSave: (nextLabel: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const nextLabel = draft.trim();
    if (!nextLabel || nextLabel === value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(nextLabel);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save name.");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return <div className="min-w-0"><div className="flex items-center gap-1"><input className="field min-w-0 py-1.5 text-sm" aria-label={`New name for ${entity}`} value={draft} autoFocus disabled={saving} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void save(); if (event.key === "Escape") setEditing(false); }} /><button type="button" aria-label={`Save ${entity} name`} onClick={() => void save()} disabled={saving || !draft.trim()} className="rounded-md p-1.5 text-lime-300 hover:bg-lime-400/10 disabled:opacity-40">{saving ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} />}</button><button type="button" aria-label={`Cancel editing ${entity}`} onClick={() => setEditing(false)} disabled={saving} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-700/50 hover:text-slate-100"><X size={15} /></button></div>{error && <p role="alert" className="mt-1 text-xs text-rose-300">{error}</p>}</div>;
  }

  return <div className="flex min-w-0 items-center gap-1"><span className="min-w-0 flex-1 truncate text-slate-200">{value}</span><button type="button" aria-label={`Rename ${entity} ${value}`} onClick={() => { setDraft(value); setError(""); setEditing(true); }} className="rounded-md p-1.5 text-slate-500 hover:bg-sky-400/10 hover:text-sky-300"><Pencil size={14} /></button></div>;
}

function ParentCategoryList({ title, kind, entries, onChange }: {
  title: string;
  kind: CategoryKind;
  entries: CatalogOption[];
  onChange: (catalog: FormsCatalog) => void;
}) {
  const [label, setLabel] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function add() {
    setSaving(true);
    try {
      onChange(await formsCatalogGateway.addParentCategory(kind, label));
      setLabel("");
      setMessage("Category created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create category.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(value: string) {
    if (!window.confirm(`Remove category "${value}"? Its subcategories must be moved first.`)) return;
    try {
      onChange(await formsCatalogGateway.removeParentCategory(kind, value));
      setMessage("Category removed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove category.");
    }
  }

  async function rename(value: string, nextLabel: string) {
    onChange(await formsCatalogGateway.renameParentCategory(kind, value, nextLabel));
    setMessage("Category renamed. Existing entries were preserved.");
  }

  return (
    <SectionCard eyebrow="Parent level" title={title}>
      <div className="mb-4 flex gap-2">
        <input className="field" aria-label={`New ${title}`} placeholder="New category" value={label} onChange={(event) => setLabel(event.target.value)} />
        <Button type="button" disabled={saving || !label.trim()} onClick={add}>
          <Plus size={16} /> Add
        </Button>
      </div>
      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
        {entries.map((entry) => (
          <div key={entry.value} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/35 px-3 py-2 text-sm">
            {entry.value === "Uncategorized" ? <span className="text-slate-200">{entry.label}</span> : <EditableLabel value={entry.label} entity="expense category" onSave={(nextLabel) => rename(entry.value, nextLabel)} />}
            {entry.value !== "Uncategorized" && <button type="button" aria-label={`Remove ${entry.label}`} onClick={() => void remove(entry.value)} className="rounded-md p-1.5 text-slate-500 hover:bg-rose-400/10 hover:text-rose-300"><Trash2 size={15} /></button>}
          </div>
        ))}
      </div>
      {message && <p role="status" className="mt-3 text-sm text-slate-400">{message}</p>}
    </SectionCard>
  );
}

function SubcategoryList({ title, kind, entries, parentCategories, onChange }: {
  title: string;
  kind: CategoryKind;
  entries: SubcategoryOption[];
  parentCategories: CatalogOption[];
  onChange: (catalog: FormsCatalog) => void;
}) {
  const [label, setLabel] = useState("");
  const [parentValue, setParentValue] = useState("Uncategorized");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedParentValue = parentCategories.some((item) => item.value === parentValue)
    ? parentValue
    : (parentCategories[0]?.value ?? "");

  async function add() {
    setSaving(true);
    try {
      onChange(await formsCatalogGateway.addSubcategory(kind, label, selectedParentValue));
      setLabel("");
      setMessage("Subcategory created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create subcategory.");
    } finally {
      setSaving(false);
    }
  }

  async function move(value: string, nextParentValue: string) {
    try {
      onChange(await formsCatalogGateway.moveSubcategory(kind, value, nextParentValue));
      setMessage("Subcategory moved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not move subcategory.");
    }
  }

  async function rename(value: string, nextLabel: string) {
    onChange(await formsCatalogGateway.renameSubcategory(kind, value, nextLabel));
    setMessage("Subcategory renamed. Existing entries were preserved.");
  }

  async function remove(value: string) {
    if (!window.confirm(`Remove subcategory "${value}"?`)) return;
    try {
      onChange(await formsCatalogGateway.removeSubcategory(kind, value));
      setMessage("Subcategory removed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove subcategory.");
    }
  }

  return (
    <SectionCard eyebrow="Entry level" title={title}>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_0.8fr_auto]">
        <input className="field" aria-label={`New ${title}`} placeholder="New subcategory" value={label} onChange={(event) => setLabel(event.target.value)} />
        <select className="field" aria-label="Parent category" value={selectedParentValue} onChange={(event) => setParentValue(event.target.value)}>
          {parentCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <Button type="button" disabled={saving || !label.trim() || !selectedParentValue} onClick={add}>
          <Plus size={16} /> Add
        </Button>
      </div>
      <div className="max-h-[34rem] space-y-1 overflow-y-auto pr-1">
        {entries.map((entry) => (
          <div key={entry.value} className="grid gap-2 rounded-lg border border-slate-800 bg-slate-950/35 px-3 py-2 text-sm sm:grid-cols-[1fr_0.8fr_auto] sm:items-center">
            <EditableLabel value={entry.label} entity="expense subcategory" onSave={(nextLabel) => rename(entry.value, nextLabel)} />
            <select className="field py-1.5 text-sm" aria-label={`Category for ${entry.label}`} value={entry.categoryValue} onChange={(event) => void move(entry.value, event.target.value)}>
              {parentCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <button type="button" aria-label={`Remove ${entry.label}`} onClick={() => void remove(entry.value)} className="justify-self-end rounded-md p-1.5 text-slate-500 hover:bg-rose-400/10 hover:text-rose-300">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      {message && <p role="status" className="mt-3 text-sm text-slate-400">{message}</p>}
    </SectionCard>
  );
}

function IncomeCategoryList({ entries, onChange }: {
  entries: CatalogOption[];
  onChange: (catalog: FormsCatalog) => void;
}) {
  const [label, setLabel] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function add() {
    setSaving(true);
    try {
      onChange(await formsCatalogGateway.addIncomeCategory(label));
      setLabel("");
      setMessage("Income category created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create income category.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(value: string) {
    if (!window.confirm(`Remove income category "${value}"?`)) return;
    try {
      onChange(await formsCatalogGateway.removeIncomeCategory(value));
      setMessage("Income category removed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove income category.");
    }
  }

  async function rename(value: string, nextLabel: string) {
    onChange(await formsCatalogGateway.renameIncomeCategory(value, nextLabel));
    setMessage("Income category renamed. Existing entries were preserved.");
  }

  return (
    <SectionCard eyebrow="Single level" title="Income categories">
      <div className="mb-4 flex gap-2">
        <input className="field" aria-label="New income category" placeholder="New income category" value={label} onChange={(event) => setLabel(event.target.value)} />
        <Button type="button" disabled={saving || !label.trim()} onClick={add}>
          <Plus size={16} /> Add
        </Button>
      </div>
      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
        {entries.map((entry) => (
          <div key={entry.value} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/35 px-3 py-2 text-sm">
            <EditableLabel value={entry.label} entity="income category" onSave={(nextLabel) => rename(entry.value, nextLabel)} />
            <button type="button" aria-label={`Remove ${entry.label}`} onClick={() => void remove(entry.value)} className="rounded-md p-1.5 text-slate-500 hover:bg-rose-400/10 hover:text-rose-300">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      {message && <p role="status" className="mt-3 text-sm text-slate-400">{message}</p>}
    </SectionCard>
  );
}

export function CatalogPage() {
  const [catalog, setCatalog] = useState<FormsCatalog | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    formsCatalogGateway.getFormsCatalog().then(setCatalog).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Catalog service is unavailable.");
    });
  }, []);

  return (
    <AppShell title="Catalog" description="Expenses use categories and subcategories. Income is a single list of categories.">
      {!catalog ? (
        <div className="panel flex min-h-72 items-center justify-center gap-3 rounded-2xl text-slate-400">
          <LoaderCircle size={20} className="animate-spin" /> {error || "Loading catalog..."}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-2">
            <ParentCategoryList title="Expense categories" kind="expense" entries={catalog.expenseParentCategories} onChange={setCatalog} />
            <IncomeCategoryList entries={catalog.incomeCategories} onChange={setCatalog} />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <SubcategoryList title="Expense subcategories" kind="expense" entries={catalog.expenseCategories} parentCategories={catalog.expenseParentCategories} onChange={setCatalog} />
          </div>
          <p className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm leading-6 text-amber-100/80">
            <strong>Safe migration:</strong> existing subcategories begin in <code>Uncategorized</code> until you classify them. Moving a subcategory changes its reporting category without altering its name or past transaction values.
          </p>
        </div>
      )}
    </AppShell>
  );
}
