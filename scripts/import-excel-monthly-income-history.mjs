import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) throw new Error("Refusing to change the database. Run with --apply after reviewing the extracted JSON.");
let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
if (payload.source !== "Grafic-data" || !Array.isArray(payload.history)) throw new Error("Expected Grafic-data monthly income history.");

const { Client } = pg;
const client = new Client(await postgresConfig());
try {
  await client.connect();
  await client.query("BEGIN");
  for (const year of payload.history) {
    if (!Number.isInteger(year.year) || !Array.isArray(year.months) || year.months.length !== 12) throw new Error("Invalid monthly income history row.");
    for (const month of year.months) {
      if (!Number.isInteger(month.month) || !Number.isInteger(month.amountCents)) throw new Error(`Invalid month for ${year.year}.`);
      await client.query(`
        INSERT INTO monthly_income_history (financial_year, financial_month, amount_cents, source, source_reference)
        VALUES ($1, $2, $3, 'excel_grafic_data', 'Grafic-data AS52:BE56')
        ON CONFLICT (financial_year, financial_month) DO UPDATE
        SET amount_cents = EXCLUDED.amount_cents, source = EXCLUDED.source,
          source_reference = EXCLUDED.source_reference, imported_at = NOW()
      `, [year.year, month.month, month.amountCents]);
    }
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ importedYears: payload.history.length, source: payload.source }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
