import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { postgresConfig, projectDir } from "./db-config.mjs";

const { Client } = pg;
const client = new Client(await postgresConfig());
const catalog = JSON.parse(await readFile(path.join(projectDir, "apps", "web", "src", "features", "catalog", "data", "forms-catalog.seed.json"), "utf8"));
const accounts = JSON.parse(await readFile(path.join(projectDir, "db", "seeds", "forms-accounts.json"), "utf8"));
const expenseTaxonomy = JSON.parse(await readFile(path.join(projectDir, "db", "seeds", "expense-taxonomy.json"), "utf8"));

const missingTaxonomy = catalog.expenseCategories.filter(
  (label) => !expenseTaxonomy.subcategoryParents[label],
);
if (missingTaxonomy.length) {
  throw new Error(`Expense taxonomy is missing: ${missingTaxonomy.join(", ")}`);
}

try {
  await client.connect();
  await client.query("BEGIN");
  try {
    for (const account of accounts) {
      await client.query(`
        INSERT INTO accounts (code, name, account_kind, credit_limit_cents)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, account_kind = EXCLUDED.account_kind, credit_limit_cents = EXCLUDED.credit_limit_cents, updated_at = NOW()
        RETURNING id
      `, [account.code, account.name, account.accountKind, account.creditLimitCents ?? null]);
      const { rows } = await client.query("SELECT id FROM accounts WHERE code = $1", [account.code]);
      const accountId = rows[0].id;
      await client.query(`
        INSERT INTO opening_balances (account_id, as_of_date, calculated_cents)
        SELECT $1, CURRENT_DATE, $2
        WHERE NOT EXISTS (SELECT 1 FROM opening_balances WHERE account_id = $1)
      `, [accountId, account.openingCalculatedCents]);
      await client.query(`
        INSERT INTO balance_checks (account_id, actual_cents)
        SELECT $1, $2
        WHERE NOT EXISTS (SELECT 1 FROM balance_checks WHERE account_id = $1)
      `, [accountId, account.openingActualCents]);
    }

    for (const kind of ["expense", "income"]) {
      await client.query(`
        INSERT INTO parent_categories (category_kind, label)
        VALUES ($1, 'Uncategorized')
        ON CONFLICT (category_kind, label) DO UPDATE SET active = TRUE, updated_at = NOW()
      `, [kind]);

      const { rows } = await client.query(
        "SELECT id FROM parent_categories WHERE category_kind = $1 AND label = 'Uncategorized'",
        [kind],
      );
      const parentCategoryId = rows[0].id;
      const labels = kind === "expense"
        ? catalog.expenseCategories
        : catalog.incomeCategories;
      for (const label of labels) {
        await client.query(`
          INSERT INTO categories (category_kind, label, parent_category_id)
          VALUES ($1, $2, $3)
          ON CONFLICT (category_kind, label) DO UPDATE SET active = TRUE, updated_at = NOW()
        `, [kind, label, parentCategoryId]);
      }
    }

    for (const label of expenseTaxonomy.parentCategories) {
      await client.query(`
        INSERT INTO parent_categories (category_kind, label)
        VALUES ('expense', $1)
        ON CONFLICT (category_kind, label) DO UPDATE SET active = TRUE, updated_at = NOW()
      `, [label]);
    }

    for (const [subcategory, parentCategory] of Object.entries(expenseTaxonomy.subcategoryParents)) {
      await client.query(`
        UPDATE categories AS subcategory
        SET parent_category_id = destination.id, updated_at = NOW()
        FROM parent_categories AS destination
        WHERE subcategory.category_kind = 'expense'
          AND subcategory.label = $1
          AND destination.category_kind = 'expense'
          AND destination.label = $2
          AND subcategory.parent_category_id = (
            SELECT id FROM parent_categories
            WHERE category_kind = 'expense' AND label = 'Uncategorized'
          )
      `, [subcategory, parentCategory]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  process.stdout.write("Forms accounts, catalog categories and expense taxonomy were seeded.\n");
} finally {
  await client.end();
}
