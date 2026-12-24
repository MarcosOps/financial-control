import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { postgresConfig, projectDir } from "./db-config.mjs";

const preview = process.argv.includes("--preview");
const apply = process.argv.includes("--apply");
if (preview === apply) throw new Error("Use exactly one of --preview or --apply.");

const normalize = (value) => String(value ?? "").trim().toLocaleLowerCase("en-CA");
const dollars = (entries) => entries.reduce((total, entry) => total + entry.amountCents, 0) / 100;

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const payload = JSON.parse(raw);
if (!Number.isInteger(payload.financialYear) || !Array.isArray(payload.income) || !Array.isArray(payload.expenses)) {
  throw new Error("Invalid historical Excel extraction payload.");
}

const mappings = JSON.parse(await readFile(path.join(projectDir, "db", "seeds", "legacy-category-mappings.json"), "utf8"));
const { Client } = pg;
const client = new Client(await postgresConfig());

function summary(entries) {
  return {
    count: entries.length,
    total: dollars(entries),
    positiveCount: entries.filter((entry) => entry.amountCents > 0).length,
    negativeCount: entries.filter((entry) => entry.amountCents < 0).length,
  };
}

try {
  await client.connect();
  const categoryRows = await client.query("SELECT id, category_kind, label FROM categories WHERE active = TRUE");
  const categories = new Map(categoryRows.rows.map((row) => [`${row.category_kind}:${normalize(row.label)}`, row]));
  const errors = [];

  function prepare(entry, kind) {
    const importedCategory = kind === "income" ? entry.category : entry.subcategory;
    const originalCategory = entry.originalCategory ?? entry.originalSubcategory ?? importedCategory;
    const mappedCategory = mappings[kind][normalize(importedCategory)] ?? String(importedCategory).trim();
    const category = categories.get(`${kind}:${normalize(mappedCategory)}`);
    const sourceSheet = entry.sourceSheet ?? (kind === "income" ? "Income" : "Expenses");
    const sourceOverride = mappings.rowSourceOverrides?.[`${payload.sourceFile}:${sourceSheet}:${entry.excelRow}`];
    const mappedSource = kind === "expense" ? (sourceOverride ?? mappings.paymentSources[normalize(entry.source)]) : null;
    if (!category) errors.push(`${kind} row ${entry.excelRow}: unmapped category "${importedCategory}" -> "${mappedCategory}"`);
    if (kind === "expense" && !mappedSource) errors.push(`expense row ${entry.excelRow}: unmapped payment source "${entry.source}"`);
    return {
      kind, date: entry.date, category, source: mappedSource, amountCents: entry.amountCents,
      legacyPaid: Boolean(entry.legacyPaid), originalCategory,
      originalSource: kind === "expense" ? (entry.originalSource ?? entry.source) : null,
      sourceSheet, sourceRow: entry.excelRow,
    };
  }

  const prepared = [
    ...payload.income.map((entry) => prepare(entry, "income")),
    ...payload.expenses.map((entry) => prepare(entry, "expense")),
  ];
  const result = {
    sourceFile: payload.sourceFile,
    financialYear: payload.financialYear,
    income: summary(payload.income),
    expenses: summary(payload.expenses),
    paidExpenses: payload.expenses.filter((entry) => entry.legacyPaid).length,
    skipped: payload.skipped ?? {},
    errors,
  };
  if (errors.length) {
    if (preview) console.log(JSON.stringify(result, null, 2));
    throw new Error(`Historical import stopped: ${errors.length} mapping issue(s).`);
  }
  if (preview) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  await client.query("BEGIN");
  try {
    const existing = await client.query(
      "SELECT id FROM historical_imports WHERE source_file = $1 AND financial_year = $2 AND status = 'active'",
      [payload.sourceFile, payload.financialYear],
    );
    if (existing.rowCount) throw new Error("This workbook year is already imported. Refusing to create duplicate history.");
    const imported = await client.query(
      "INSERT INTO historical_imports (source_file, financial_year) VALUES ($1, $2) RETURNING id",
      [payload.sourceFile, payload.financialYear],
    );
    const importId = imported.rows[0].id;
    for (const entry of prepared) {
      await client.query(`
        INSERT INTO historical_transactions
          (import_id, source_sheet, source_row, entry_kind, entry_date, category_id, payment_source, amount_cents, legacy_paid, original_category_label, original_source)
        VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11)
      `, [importId, entry.sourceSheet, entry.sourceRow, entry.kind, entry.date, entry.category.id, entry.source,
        entry.amountCents, entry.legacyPaid, entry.originalCategory, entry.originalSource]);
    }
    await client.query("COMMIT");
    console.log(JSON.stringify({ ...result, imported: prepared.length }, null, 2));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
} finally {
  await client.end();
}
