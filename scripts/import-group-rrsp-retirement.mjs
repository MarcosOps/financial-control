import { readFile } from "node:fs/promises";
import pg from "pg";
import { postgresConfig } from "./db-config.mjs";

const [inputPath, mode] = process.argv.slice(2);
if (!inputPath) throw new Error("Usage: node scripts/import-group-rrsp-retirement.mjs <history.json> [--apply]");

const payload = JSON.parse(await readFile(inputPath, "utf8"));
if (!Array.isArray(payload.records) || !payload.records.length) throw new Error("No RETIREMENT records found in input.");

const summary = payload.totals;
console.log(`Preview: ${payload.records.length} rows from ${payload.source}`);
console.log(`Employee RRSP: $${summary.employeeContribution.toFixed(2)}`);
console.log(`Employer DPSP: $${summary.employerContribution.toFixed(2)}`);
console.log(`Return: $${summary.periodReturn.toFixed(2)}`);
console.log(`Current balance: $${summary.currentBalance.toFixed(2)}`);
if (mode !== "--apply") {
  console.log("No changes made. Re-run with --apply to import.");
  process.exit(0);
}

const client = new pg.Client(await postgresConfig());
const cents = (value) => Math.round(Number(value) * 100);
let entryRows = 0;
try {
  await client.connect();
  await client.query("BEGIN");
  for (const row of payload.records) {
    const prefix = `retirement-row-${row.row}`;
    const entry = await client.query(`
      INSERT INTO group_rrsp_entries
        (entry_date, total_purchased_cents, investment_return_cents, source, external_key)
      VALUES ($1::date, $2, $3, 'excel_retirement_import', $4)
      ON CONFLICT (external_key) DO NOTHING
    `, [row.date, cents(row.employeeContribution + row.employerContribution), cents(row.periodReturn), prefix]);
    entryRows += entry.rowCount ?? 0;
  }
  await client.query("COMMIT");
  console.log(`Imported ${entryRows} Group RRSP entries.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
