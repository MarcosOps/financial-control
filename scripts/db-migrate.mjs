import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { postgresConfig, projectDir } from "./db-config.mjs";

const migrationsDir = path.join(projectDir, "db", "migrations");
const { Client } = pg;
const client = new Client(await postgresConfig());

try {
  await client.connect();
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const applied = new Set((await client.query("SELECT filename FROM schema_migrations")).rows.map((row) => row.filename));
  const files = (await readdir(migrationsDir)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();

  for (const filename of files) {
    if (applied.has(filename)) continue;
    const sql = await readFile(path.join(migrationsDir, filename), "utf8");
    process.stdout.write(`Applying ${filename}...\n`);
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  process.stdout.write("Database migrations are current.\n");
} finally {
  await client.end();
}
