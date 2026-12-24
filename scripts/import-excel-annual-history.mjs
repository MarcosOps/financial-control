import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

if (!process.argv.includes("--apply")) {
  throw new Error("Refusing to change the database. Run with --apply after reviewing the extracted JSON.");
}

let rawPayload = "";
for await (const chunk of process.stdin) rawPayload += chunk;
const payload = JSON.parse(rawPayload);
if (payload.source !== "Grafic-data" || !Array.isArray(payload.history)) {
  throw new Error("Expected annual history extracted from Grafic-data.");
}

const { Client } = pg;
const client = new Client(await postgresConfig());

try {
  await client.connect();
  await client.query("BEGIN");
  for (const item of payload.history) {
    if (!Number.isInteger(item.year) || !Number.isInteger(item.incomeCents) || !Number.isInteger(item.savingsCents)) {
      throw new Error(`Invalid annual history row for ${item.year ?? "unknown year"}.`);
    }
    await client.query(`
      INSERT INTO annual_financial_history (financial_year, income_cents, savings_cents, source, source_reference)
      VALUES ($1, $2, $3, 'excel_grafic_data', 'Grafic-data annual history')
      ON CONFLICT (financial_year) DO UPDATE
      SET income_cents = EXCLUDED.income_cents,
          savings_cents = EXCLUDED.savings_cents,
          source = EXCLUDED.source,
          source_reference = EXCLUDED.source_reference,
          imported_at = NOW()
    `, [item.year, item.incomeCents, item.savingsCents]);
    for (const category of item.categories) {
      if (typeof category.category !== "string" || !category.category || !Number.isInteger(category.amountCents)) {
        throw new Error(`Invalid category history for ${item.year}.`);
      }
      await client.query(`
        INSERT INTO annual_category_spending_history
          (financial_year, parent_category_label, amount_cents, source, source_reference)
        VALUES ($1, $2, $3, 'excel_grafic_data', 'Grafic-data AT18:BG23')
        ON CONFLICT (financial_year, parent_category_label) DO UPDATE
        SET amount_cents = EXCLUDED.amount_cents,
            source = EXCLUDED.source,
            source_reference = EXCLUDED.source_reference,
            imported_at = NOW()
      `, [item.year, category.category, category.amountCents]);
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
