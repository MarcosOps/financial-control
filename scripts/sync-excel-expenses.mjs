import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

const apply = process.argv.includes("--apply");
const preview = process.argv.includes("--preview");
if (!apply && !preview) throw new Error("Use --preview or --apply.");

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const payload = JSON.parse(raw);
const { Client } = pg;
const client = new Client(await postgresConfig());
const accountCode = { CASH: "WEALTHSIMPLE", RBC: "RBC_CARD", BMO: "BMO_CARD", WS_VISA: "WS_VISA_CARD" };
const balanceCode = {
  "cash:Cash": "CASH", "cash:RBC": "RBC_CASH", "cash:Wealthsimple": "WEALTHSIMPLE", "cash:Simple": "SIMPLE",
  "card:RBC": "RBC_CARD", "card:BMO": "BMO_CARD", "card:WS VISA": "WS_VISA_CARD",
};
const normalize = (value) => value.trim().toLocaleLowerCase("en-CA");
const key = (date, category, source, cents) => `${date}|${normalize(category)}|${source}|${cents}`;

try {
  await client.connect();
  await client.query("BEGIN");
  const categories = await client.query("SELECT id, label FROM categories WHERE category_kind = 'expense' AND active = TRUE");
  const categoryIds = new Map(categories.rows.map((row) => [normalize(row.label), row.id]));
  const existing = await client.query(`
    SELECT transaction.id, transaction.entry_date::text, category.label, transaction.payment_source, transaction.amount_cents
    FROM transactions transaction JOIN categories category ON category.id = transaction.category_id
    WHERE transaction.entry_kind = 'expense' AND transaction.status = 'active'
  `);
  const existingByKey = new Map();
  for (const row of existing.rows) {
    const entryKey = key(row.entry_date, row.label, row.payment_source, row.amount_cents);
    existingByKey.set(entryKey, [...(existingByKey.get(entryKey) ?? []), row.id]);
  }
  const missing = [];
  for (const entry of payload.expenses) {
    const entryKey = key(entry.date, entry.subcategory, entry.source, entry.amountCents);
    const ids = existingByKey.get(entryKey) ?? [];
    if (ids.length) ids.pop();
    else missing.push(entry);
  }
  const unexpected = [...existingByKey.values()].flat();
  if (unexpected.length) throw new Error(`Stopped: ${unexpected.length} active database expenses are not present in the XLSM.`);
  if (missing.some((entry) => entry.legacyPaid)) throw new Error("Stopped: new XLSM PG entries need a payment-review import and were not added.");
  if (preview) {
    await client.query("ROLLBACK");
    console.log(JSON.stringify({ pendingExpenses: missing.length, pendingTotal: missing.reduce((sum, entry) => sum + entry.amountCents, 0) / 100 }));
    await client.end();
    process.exit(0);
  }
  const accountRows = await client.query("SELECT id, code FROM accounts WHERE active = TRUE");
  const accounts = new Map(accountRows.rows.map((row) => [row.code, row.id]));
  for (const entry of missing) {
    const categoryId = categoryIds.get(normalize(entry.subcategory));
    if (!categoryId) throw new Error(`Expense subcategory not found: ${entry.subcategory} (Excel row ${entry.excelRow})`);
    await client.query(`INSERT INTO transactions
      (entry_kind, entry_date, account_id, category_id, payment_source, amount_cents, legacy_paid)
      VALUES ('expense', $1::date, $2, $3, $4, $5, FALSE)`,
      [entry.date, accounts.get(accountCode[entry.source]), categoryId, entry.source, entry.amountCents]);
  }
  for (const [name, actualCents] of Object.entries(payload.formBalances)) {
    const accountId = accounts.get(balanceCode[name]);
    if (accountId) await client.query(`INSERT INTO balance_checks (account_id, actual_cents, note)
      VALUES ($1, $2, 'Synced from financial-management-2026.xlsm Forms balances')`, [accountId, actualCents]);
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ insertedExpenses: missing.length, insertedTotal: missing.reduce((sum, entry) => sum + entry.amountCents, 0) / 100 }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
