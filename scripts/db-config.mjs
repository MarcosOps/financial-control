import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseEnv(text) {
  return Object.fromEntries(
    text.split(/\r?\n/).flatMap((line) => {
      const clean = line.trim();
      if (!clean || clean.startsWith("#")) return [];
      const separator = clean.indexOf("=");
      if (separator < 1) return [];
      return [[clean.slice(0, separator).trim(), clean.slice(separator + 1).trim()]];
    }),
  );
}

export async function postgresConfig() {
  const environmentValues = {
    POSTGRES_DB: process.env.POSTGRES_DB,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
  };
  const hasRuntimeConfig = Object.values(environmentValues).every(Boolean);
  let values = environmentValues;

  if (!hasRuntimeConfig) {
    const environmentPath = path.join(projectDir, "config", "postgres.env");
    try {
      values = parseEnv(await readFile(environmentPath, "utf8"));
    } catch {
      throw new Error("Missing PostgreSQL environment variables and config/postgres.env. Set POSTGRES_DB, POSTGRES_USER and POSTGRES_PASSWORD, or create the local config file.");
    }
  }

  const host = process.env.POSTGRES_HOST ?? "127.0.0.1";
  const port = Number(process.env.POSTGRES_PORT ?? "5432");
  if (!Number.isInteger(port) || port <= 0) throw new Error("POSTGRES_PORT must be a valid port.");

  return {
    host,
    port,
    user: values.POSTGRES_USER,
    password: values.POSTGRES_PASSWORD,
    database: values.POSTGRES_DB,
  };
}
