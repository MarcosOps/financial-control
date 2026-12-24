import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) {
  throw new Error("Refusing to change the database. Run with --apply after reviewing the extracted JSON.");
}

let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
if (payload.source !== "wealthsimple" || !Array.isArray(payload.dividends)) {
  throw new Error("Expected Wealthsimple dividend data.");
}

const validAccounts = new Set(["TFSA", "RRSP_WEALTHSIMPLE", "NON_REGISTERED"]);
const { Client } = pg;
const client = new Client(await postgresConfig());
let imported = 0;

try {
  await client.connect();
  await client.query("BEGIN");
  for (const item of payload.dividends) {
    if (!validAccounts.has(item.account) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)
      || !/^[A-Z0-9._-]+$/.test(item.symbol) || !Number.isInteger(item.amountCents)
      || item.amountCents <= 0 || typeof item.externalKey !== "string") {
      throw new Error("Invalid dividend row.");
    }
    const result = await client.query(`
      INSERT INTO investment_dividends
        (received_date, account_code, symbol, security_name, amount_cents, source, external_key)
      VALUES ($1::date, $2, $3, $4, $5, 'wealthsimple_import', $6)
      ON CONFLICT (external_key) DO NOTHING
    `, [item.date, item.account, item.symbol, item.securityName ?? null, item.amountCents, item.externalKey]);
    imported += result.rowCount ?? 0;
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ receivedRows: payload.dividends.length, importedRows: imported, skippedRows: payload.dividends.length - imported }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
