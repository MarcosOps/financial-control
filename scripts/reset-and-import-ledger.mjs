import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) {
  throw new Error("Refusing to change the database. Run with --apply after taking a backup.");
}

let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
const { Client } = pg;
const client = new Client(await postgresConfig());
const accountCode = { CASH: "WEALTHSIMPLE", RBC: "RBC_CARD", BMO: "BMO_CARD", WS_VISA: "WS_VISA_CARD" };
const expectedBalances = {
  CASH: 0, RBC_CASH: 1088, WEALTHSIMPLE: 44461, SIMPLE: 0,
  RBC_CARD: 0, BMO_CARD: 0, WS_VISA_CARD: 314017,
};

function normalized(value) {
  return value.trim().toLocaleLowerCase("en-CA");
}

try {
  await client.connect();
  await client.query("BEGIN");
  await client.query(`TRUNCATE TABLE reconciliation_lines, reconciliation_imports, account_transfers,
    transactions, balance_checks, card_statements, opening_balances RESTART IDENTITY CASCADE`);

  const accountRows = await client.query("SELECT id, code FROM accounts WHERE active = TRUE");
  const accounts = new Map(accountRows.rows.map((row) => [row.code, row.id]));
  const categories = await client.query("SELECT id, category_kind, label FROM categories WHERE active = TRUE");
  const categoryId = new Map(categories.rows.map((row) => [`${row.category_kind}:${normalized(row.label)}`, row.id]));
  const effects = Object.fromEntries(Object.keys(expectedBalances).map((code) => [code, 0]));

  for (const entry of payload.income) {
    const category = categoryId.get(`income:${normalized(entry.category)}`);
    if (!category) throw new Error(`Income category not found: ${entry.category} (Excel row ${entry.excelRow})`);
    await client.query(`INSERT INTO transactions (entry_kind, entry_date, account_id, category_id, amount_cents)
      VALUES ('income', $1::date, $2, $3, $4)`, [entry.date, accounts.get("CASH"), category, entry.amountCents]);
    effects.CASH += entry.amountCents;
  }
  for (const entry of payload.expenses) {
    const category = categoryId.get(`expense:${normalized(entry.subcategory)}`);
    if (!category) throw new Error(`Expense subcategory not found: ${entry.subcategory} (Excel row ${entry.excelRow})`);
    const code = accountCode[entry.source];
    if (!code) throw new Error(`Expense source not mapped: ${entry.source}`);
    await client.query(`INSERT INTO transactions
      (entry_kind, entry_date, account_id, category_id, payment_source, amount_cents, legacy_paid)
      VALUES ('expense', $1::date, $2, $3, $4, $5, $6)`,
      [entry.date, accounts.get(code), category, entry.source, entry.amountCents, entry.legacyPaid]);
    effects[code] += code === "WEALTHSIMPLE" ? -entry.amountCents : entry.amountCents;
  }
  for (const [code, target] of Object.entries(expectedBalances)) {
    const accountId = accounts.get(code);
    if (!accountId) throw new Error(`Account not found: ${code}`);
    const opening = target - effects[code];
    await client.query(`INSERT INTO opening_balances (account_id, as_of_date, calculated_cents) VALUES ($1, CURRENT_DATE, $2)`, [accountId, opening]);
    await client.query(`INSERT INTO balance_checks (account_id, actual_cents, note) VALUES ($1, $2, 'Imported from financial-management-2026.xlsm Forms balances')`, [accountId, target]);
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ importedIncome: payload.income.length, importedExpenses: payload.expenses.length, balances: expectedBalances }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
