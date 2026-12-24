"use client";

import type {
  CategoryKind,
  FormsCatalog,
  FormsCatalogGateway,
} from "@financial/contracts";

async function request<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Catalog service is unavailable.");
  return response.json() as Promise<T>;
}

async function mutate<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "Catalog service is unavailable.");
  }
  return response.json() as Promise<T>;
}

export const formsCatalogGateway: FormsCatalogGateway = {
  getFormsCatalog: () => request<FormsCatalog>("/api/catalog/forms"),
  addParentCategory: (kind: CategoryKind, label: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/parent-categories", {
      method: "POST",
      body: JSON.stringify({ kind, label }),
    }),
  renameParentCategory: (kind: CategoryKind, value: string, label: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/parent-categories", {
      method: "PATCH",
      body: JSON.stringify({ kind, value, label }),
    }),
  removeParentCategory: (kind: CategoryKind, value: string) =>
    mutate<FormsCatalog>(
      `/api/catalog/forms/parent-categories?kind=${encodeURIComponent(kind)}&value=${
        encodeURIComponent(value)
      }`,
      { method: "DELETE" },
    ),
  addSubcategory: (kind: CategoryKind, label: string, parentValue: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/categories", {
      method: "POST",
      body: JSON.stringify({ kind, label, parentValue }),
    }),
  renameSubcategory: (kind: CategoryKind, value: string, label: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/categories", {
      method: "PATCH",
      body: JSON.stringify({ kind, value, label }),
    }),
  moveSubcategory: (kind: CategoryKind, value: string, parentValue: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/categories", {
      method: "PATCH",
      body: JSON.stringify({ kind, value, parentValue }),
    }),
  removeSubcategory: (kind: CategoryKind, value: string) =>
    mutate<FormsCatalog>(
      `/api/catalog/forms/categories?kind=${encodeURIComponent(kind)}&value=${
        encodeURIComponent(value)
      }`,
      { method: "DELETE" },
    ),
  addIncomeCategory: (label: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/income-categories", {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  renameIncomeCategory: (value: string, label: string) =>
    mutate<FormsCatalog>("/api/catalog/forms/income-categories", {
      method: "PATCH",
      body: JSON.stringify({ value, label }),
    }),
  removeIncomeCategory: (value: string) =>
    mutate<FormsCatalog>(
      `/api/catalog/forms/income-categories?value=${encodeURIComponent(value)}`,
      { method: "DELETE" },
    ),
};
