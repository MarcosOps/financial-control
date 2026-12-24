#!/usr/bin/env node
/** Import non-dividend Wealthsimple investment activities without duplicating the dividend ledger. */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

const file = process.argv[2];
const accountIndex = process.argv.indexOf("--account");
const accountName = accountIndex >= 0 ? process.argv[accountIndex + 1] : "Non-registered";
if (!file || !process.argv.includes("--apply") || !accountName) {
  throw new Error("Usage: node scripts/import-ws-investment-activities.mjs <activities.csv> --account <TFSA|RRSP|Non-registered> --apply");
}

function parseCsv(text) {
  const rows = [];
  let cell = ""; let row = []; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted && char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === ",") { row.push(cell); cell = ""; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); cell = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...data] = rows;
  return data.map((values) => Object.fromEntries(header.map((key, index) => [key, values[index] ?? ""])));
}

const accountCodes = { TFSA: "TFSA", RRSP: "RRSP_WEALTHSIMPLE", "Non-registered": "NON_REGISTERED" };
const kinds = {
  "Trade:BUY": "BUY", "Trade:SELL": "SELL", Fee: "FEE", Tax: "TAX", ReturnOfCapital: "RETURN_OF_CAPITAL",
  NonCashDistribution: "NON_CASH_DISTRIBUTION", StockDividend: "STOCK_DIVIDEND", LegacyCorporateAction: "CORPORATE_ACTION",
  CorporateAction: "CORPORATE_ACTION", MoneyMovement: "CASH_MOVEMENT", AdministrativePayment: "CASH_MOVEMENT",
};
const cents = (value) => Math.round(Number(value || 0) * 100);
const decimal = (value) => value === "" ? null : Number(value);
const normalized = (value) => (value || "").trim() || null;
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");

if (!accountCodes[accountName]) throw new Error(`Unsupported Wealthsimple account: ${accountName}`);
const rows = parseCsv((await fs.readFile(file, "utf8")).replace(/^\uFEFF/, "")).filter((row) => row.account_type === accountName && row.activity_type !== "Dividend");
const client = new pg.Client(await postgresConfig());
let imported = 0;
try {
  await client.connect();
  await client.query("BEGIN");
  for (const row of rows) {
    const kind = kinds[`${row.activity_type}:${row.activity_sub_type}`] ?? kinds[row.activity_type] ?? "OTHER";
    const externalKey = `wealthsimple-activity:${hash([row.effective_date, row.effective_time, row.account_id, row.activity_type, row.activity_sub_type, row.symbol, row.quantity, row.unit_price, row.net_cash_amount, row.description].join("\x1f"))}`;
    const result = await client.query(`
      INSERT INTO investment_activities
        (account_code, activity_date, activity_kind, activity_sub_type, description, symbol, security_name,
         currency, quantity, unit_price, commission_cents, cash_amount_cents, cash_amount, source, external_key)
      VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'wealthsimple_import', $14)
      ON CONFLICT (external_key) DO UPDATE SET cash_amount = EXCLUDED.cash_amount
    `, [
      accountCodes[accountName], row.effective_date, kind, normalized(row.activity_sub_type), normalized(row.description),
      normalized(row.symbol)?.toUpperCase() ?? null, normalized(row.name), row.currency || "CAD", decimal(row.quantity),
      decimal(row.unit_price), cents(row.commission), cents(row.net_cash_amount), decimal(row.net_cash_amount) ?? 0, externalKey,
    ]);
    imported += result.rowCount ?? 0;
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ receivedRows: rows.length, importedRows: imported, skippedRows: rows.length - imported }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally { await client.end(); }
