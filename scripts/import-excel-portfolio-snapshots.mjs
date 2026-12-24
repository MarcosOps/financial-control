#!/usr/bin/env node
/** Import reviewed market-value closes extracted from Grafic-data. */
import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) {
  throw new Error("Refusing to change the database. Review the extracted JSON, then run with --apply.");
}

let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
const supportedAccounts = new Set(["TFSA", "RRSP_WEALTHSIMPLE", "NON_REGISTERED", "CRYPTO"]);
if (payload.source !== "Grafic-data" || !supportedAccounts.has(payload.account) || !Array.isArray(payload.snapshots)) {
  throw new Error("Expected portfolio snapshots extracted from Grafic-data.");
}

const validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
for (const snapshot of payload.snapshots) {
  if (!validDate(snapshot.date) || !Number.isSafeInteger(snapshot.marketValueCents) || snapshot.marketValueCents <= 0) {
    throw new Error("Invalid portfolio snapshot payload.");
  }
}

const client = new pg.Client(await postgresConfig());
try {
  await client.connect();
  await client.query("BEGIN");
  for (const snapshot of payload.snapshots) {
    await client.query(`
      INSERT INTO investment_account_snapshots
        (account_code, snapshot_date, market_value_cents, book_cost_cents, dividends_cents, quote_coverage)
      VALUES ($1, $2::date, $3, 0, 0, 0)
      ON CONFLICT (account_code, snapshot_date) DO UPDATE
      SET market_value_cents = EXCLUDED.market_value_cents,
          book_cost_cents = EXCLUDED.book_cost_cents,
          dividends_cents = EXCLUDED.dividends_cents,
          quote_coverage = EXCLUDED.quote_coverage,
          updated_at = NOW()
    `, [payload.account, snapshot.date, snapshot.marketValueCents]);
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ importedSnapshots: payload.snapshots.length, account: payload.account, source: payload.source, sourceReference: payload.sourceReference }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
