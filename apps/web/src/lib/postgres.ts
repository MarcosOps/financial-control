import { Pool } from "pg";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const globalPool = globalThis as typeof globalThis & {
  personalFinancePool?: Pool;
};

/** Lets `npm run dev` reuse the private local database configuration. */
function loadLocalDatabaseEnvironment() {
  if (process.env.POSTGRES_DB && process.env.POSTGRES_USER && process.env.POSTGRES_PASSWORD) {
    return;
  }

  const environmentPath = resolve(process.cwd(), "config/postgres.env");
  if (!existsSync(environmentPath)) return;

  for (const rawLine of readFileSync(environmentPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
    if (/^[A-Z_][A-Z0-9_]*$/.test(name) && !process.env[name]) {
      process.env[name] = value;
    }
  }
}

function databaseConfig() {
  loadLocalDatabaseEnvironment();
  const required = [
    "POSTGRES_DB",
    "POSTGRES_USER",
    "POSTGRES_PASSWORD",
  ] as const;
  for (const name of required) {
    if (!process.env[name]) {
      throw new Error(`Missing ${name} for PostgreSQL connection.`);
    }
  }
  return {
    host: process.env.POSTGRES_HOST ??
      (process.env.NODE_ENV === "production"
        ? "financial-postgres"
        : "127.0.0.1"),
    port: Number(process.env.POSTGRES_PORT ?? "5432"),
    database: process.env.POSTGRES_DB,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
  };
}

export function getPostgres() {
  if (globalPool.personalFinancePool) return globalPool.personalFinancePool;
  const pool = new Pool({
    ...databaseConfig(),
    // The application runs as one long-lived service in the local container and
    // later in Kubernetes. Reusing one bounded pool prevents every API request
    // from opening its own PostgreSQL connections.
    max: Number(process.env.POSTGRES_POOL_MAX ?? "5"),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  globalPool.personalFinancePool = pool;
  return pool;
}
