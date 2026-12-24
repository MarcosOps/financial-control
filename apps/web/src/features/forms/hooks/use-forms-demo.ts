"use client";

import { useEffect, useState } from "react";
import type {
  BalanceKind,
  ExpenseDraft,
  FormsCatalog,
  FormsSnapshot,
  IncomeDraft,
} from "@financial/contracts";
import { formsCatalogGateway } from "@/features/catalog/services/http-forms-catalog-gateway";
import { formsGateway } from "@/features/forms/services/http-forms-gateway";

type SaveResult = { ok: true; message: string } | {
  ok: false;
  message: string;
};

export function useFormsDemo() {
  const [snapshot, setSnapshot] = useState<FormsSnapshot | null>(null);
  const [catalog, setCatalog] = useState<FormsCatalog | null>(null);

  useEffect(() => {
    Promise.all([
      formsGateway.getSnapshot(),
      formsCatalogGateway.getFormsCatalog(),
    ])
      .then(([snapshotData, catalogData]) => {
        setSnapshot(snapshotData);
        setCatalog(catalogData);
      })
      .catch(() => undefined);
  }, []);

  async function saveExpense(draft: ExpenseDraft): Promise<SaveResult> {
    if (
      !draft.subcategory || !Number.isFinite(draft.amount) || draft.amount === 0
    ) {
      return {
        ok: false,
        message: "Select a subcategory and enter a non-zero amount.",
      };
    }
    try {
      const result = await formsGateway.createExpense(draft);
      setSnapshot(result.snapshot);
      return { ok: true, message: "Expense saved." };
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error.";
      return { ok: false, message: detail };
    }
  }

  async function saveIncome(draft: IncomeDraft): Promise<SaveResult> {
    if (
      !draft.category || !Number.isFinite(draft.amount) || draft.amount === 0
    ) {
      return {
        ok: false,
        message: "Select a category and enter a non-zero amount.",
      };
    }
    try {
      const result = await formsGateway.createIncome(draft);
      setSnapshot(result.snapshot);
      return { ok: true, message: "Income saved." };
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error.";
      return { ok: false, message: detail };
    }
  }

  async function updateActualBalance(
    kind: BalanceKind,
    name: string,
    actual: number,
  ) {
    const updated = await formsGateway.updateActualBalance(kind, name, actual);
    setSnapshot(updated);
  }

  async function updateClosedStatement(name: string, closedStatement: number) {
    const updated = await formsGateway.updateClosedStatement(name, closedStatement);
    setSnapshot(updated);
  }

  return {
    snapshot,
    catalog,
    saveExpense,
    saveIncome,
    updateActualBalance,
    updateClosedStatement,
  };
}
