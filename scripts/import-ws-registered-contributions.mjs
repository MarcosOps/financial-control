import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) {
  throw new Error("Refusing to change the database. Run with --apply after reviewing the extracted JSON.");
}

let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
if (payload.source !== "wealthsimple" || !Array.isArray(payload.contributions)) throw new Error("Expected Wealthsimple contribution data.");

const { Client } = pg;
const client = new Client(await postgresConfig());
try {
  await client.connect();
  await client.query("BEGIN");
  for (const item of payload.contributions) {
    if (!['TFSA', 'RRSP'].includes(item.account) || !['contribution', 'withdrawal'].includes(item.direction) || !Number.isInteger(item.amountCents) || item.amountCents <= 0) {
      throw new Error("Invalid registered contribution row.");
    }
    await client.query(`
      INSERT INTO investment_contributions
        (contribution_date, registered_account_id, direction, amount_cents, source, external_key)
      SELECT $1::date, account.id, $2, $3, 'wealthsimple_import', $4
      FROM accounts account WHERE account.code = $5 AND account_kind = 'investment'
      ON CONFLICT (external_key) DO NOTHING
    `, [item.date, item.direction, item.amountCents, item.externalKey, item.account]);
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ importedRows: payload.contributions.length, source: payload.source }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
