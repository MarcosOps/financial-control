import type {
  CatalogOption,
  CategoryKind,
  FormsCatalog,
  PaymentMethod,
  PaymentSource,
  SubcategoryOption,
} from "@financial/contracts";
import seed from "@/features/catalog/data/forms-catalog.seed.json";
import { getPostgres } from "@/lib/postgres";

const paymentMethods = seed.paymentMethods as PaymentMethod[];

async function subcategories(kind: CategoryKind): Promise<SubcategoryOption[]> {
  const postgres = getPostgres();
  const result = await postgres.query<{
    subcategory_label: string;
    category_label: string;
  }>(
    `
    SELECT subcategory.label AS subcategory_label, parent.label AS category_label
    FROM categories AS subcategory
    JOIN parent_categories AS parent ON parent.id = subcategory.parent_category_id
    WHERE subcategory.category_kind = $1
      AND subcategory.active = TRUE
      AND parent.active = TRUE
    ORDER BY parent.label, subcategory.label
  `,
    [kind],
  );
  return result.rows.map((row) => ({
    value: row.subcategory_label,
    label: row.subcategory_label,
    categoryValue: row.category_label,
    categoryLabel: row.category_label,
  }));
}

async function parentCategories(kind: CategoryKind): Promise<CatalogOption[]> {
  const result = await getPostgres().query<{ label: string }>(
    `
      SELECT label FROM parent_categories
      WHERE category_kind = $1 AND active = TRUE
      ORDER BY label
    `,
    [kind],
  );
  return result.rows.map((row) => ({ value: row.label, label: row.label }));
}

async function flatIncomeCategories(): Promise<CatalogOption[]> {
  const result = await getPostgres().query<{ label: string }>(
    `
      SELECT label FROM categories
      WHERE category_kind = 'income' AND active = TRUE
      ORDER BY label
    `,
  );
  return result.rows.map((row) => ({ value: row.label, label: row.label }));
}

export const formsCatalogService = {
  async getCatalog(): Promise<FormsCatalog> {
    const [expenseCategories, incomeCategories, expenseParentCategories] = await Promise.all([
      subcategories("expense"),
      flatIncomeCategories(),
      parentCategories("expense"),
    ]);
    return {
      paymentMethods,
      expenseCategories,
      incomeCategories,
      expenseParentCategories,
    };
  },

  hasPaymentMethod(source: unknown): source is PaymentSource {
    return typeof source === "string" &&
      paymentMethods.some((item) => item.value === source);
  },

  async hasSubcategory(kind: CategoryKind, subcategory: unknown): Promise<boolean> {
    if (typeof subcategory !== "string") return false;
    const result = await getPostgres().query(
      `
      SELECT 1
      FROM categories AS subcategory
      JOIN parent_categories AS parent ON parent.id = subcategory.parent_category_id
      WHERE subcategory.category_kind = $1
        AND subcategory.label = $2
        AND subcategory.active = TRUE
        AND parent.active = TRUE
    `,
      [kind, subcategory],
    );
    return result.rowCount === 1;
  },

  async hasIncomeCategory(category: unknown): Promise<boolean> {
    if (typeof category !== "string") return false;
    const result = await getPostgres().query(
      `
        SELECT 1 FROM categories
        WHERE category_kind = 'income' AND label = $1 AND active = TRUE
      `,
      [category],
    );
    return result.rowCount === 1;
  },

  async addParentCategory(kind: CategoryKind, label: string): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Parent categories are used only for expenses.");
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Category label is required.");
    await getPostgres().query(
      `
      INSERT INTO parent_categories (category_kind, label) VALUES ($1, $2)
      ON CONFLICT (category_kind, label) DO UPDATE SET active = TRUE, updated_at = NOW()
    `,
      [kind, cleanLabel],
    );
    return this.getCatalog();
  },

  async removeParentCategory(
    kind: CategoryKind,
    value: string,
  ): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Parent categories are used only for expenses.");
    if (value === "Uncategorized") {
      throw new Error("Uncategorized is required as a safe category.");
    }
    const result = await getPostgres().query(
      `
      UPDATE parent_categories AS parent SET active = FALSE, updated_at = NOW()
      WHERE parent.category_kind = $1 AND parent.label = $2 AND parent.active = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM categories AS subcategory
          WHERE subcategory.parent_category_id = parent.id AND subcategory.active = TRUE
        )
    `,
      [kind, value],
    );
    if (!result.rowCount) {
      throw new Error("Move or remove its subcategories before removing this category.");
    }
    return this.getCatalog();
  },

  async renameParentCategory(
    kind: CategoryKind,
    value: string,
    label: string,
  ): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Parent categories are used only for expenses.");
    if (value === "Uncategorized") throw new Error("Uncategorized is required as a safe category.");
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Category label is required.");
    try {
      const result = await getPostgres().query(
        `
        UPDATE parent_categories SET label = $3, updated_at = NOW()
        WHERE category_kind = $1 AND label = $2 AND active = TRUE
        RETURNING id
      `,
        [kind, value, cleanLabel],
      );
      if (!result.rowCount) throw new Error("Category was not found.");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        throw new Error("A category with that name already exists.");
      }
      throw error;
    }
    return this.getCatalog();
  },

  async addSubcategory(
    kind: CategoryKind,
    label: string,
    parentValue: string,
  ): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Subcategories are used only for expenses.");
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Subcategory label is required.");
    const result = await getPostgres().query(
      `
      INSERT INTO categories (category_kind, label, parent_category_id)
      SELECT $1, $2, parent.id
      FROM parent_categories AS parent
      WHERE parent.category_kind = $1 AND parent.label = $3 AND parent.active = TRUE
      ON CONFLICT (category_kind, label) DO UPDATE
        SET active = TRUE, parent_category_id = EXCLUDED.parent_category_id, updated_at = NOW()
      RETURNING id
    `,
      [kind, cleanLabel, parentValue],
    );
    if (!result.rowCount) throw new Error("Choose an active category.");
    return this.getCatalog();
  },

  async moveSubcategory(
    kind: CategoryKind,
    value: string,
    parentValue: string,
  ): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Subcategories are used only for expenses.");
    const result = await getPostgres().query(
      `
      UPDATE categories AS subcategory
      SET parent_category_id = parent.id, updated_at = NOW()
      FROM parent_categories AS parent
      WHERE subcategory.category_kind = $1 AND subcategory.label = $2
        AND parent.category_kind = $1 AND parent.label = $3 AND parent.active = TRUE
      RETURNING subcategory.id
    `,
      [kind, value, parentValue],
    );
    if (!result.rowCount) throw new Error("Subcategory or destination category was not found.");
    return this.getCatalog();
  },

  async renameSubcategory(
    kind: CategoryKind,
    value: string,
    label: string,
  ): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Subcategories are used only for expenses.");
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Subcategory label is required.");
    try {
      const result = await getPostgres().query(
        `
        UPDATE categories SET label = $3, updated_at = NOW()
        WHERE category_kind = $1 AND label = $2 AND active = TRUE
        RETURNING id
      `,
        [kind, value, cleanLabel],
      );
      if (!result.rowCount) throw new Error("Subcategory was not found.");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        throw new Error("A subcategory with that name already exists.");
      }
      throw error;
    }
    return this.getCatalog();
  },

  async removeSubcategory(kind: CategoryKind, value: string): Promise<FormsCatalog> {
    if (kind !== "expense") throw new Error("Subcategories are used only for expenses.");
    const result = await getPostgres().query(
      `
      UPDATE categories SET active = FALSE, updated_at = NOW()
      WHERE category_kind = $1 AND label = $2 AND active = TRUE
      RETURNING id
    `,
      [kind, value],
    );
    if (!result.rowCount) throw new Error("Subcategory was not found.");
    return this.getCatalog();
  },

  async addIncomeCategory(label: string): Promise<FormsCatalog> {
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Income category label is required.");
    const result = await getPostgres().query(
      `
      INSERT INTO categories (category_kind, label, parent_category_id)
      SELECT 'income', $1, parent.id
      FROM parent_categories AS parent
      WHERE parent.category_kind = 'income' AND parent.label = 'Uncategorized'
      ON CONFLICT (category_kind, label) DO UPDATE SET active = TRUE, updated_at = NOW()
      RETURNING id
    `,
      [cleanLabel],
    );
    if (!result.rowCount) throw new Error("Income category setup was not found.");
    return this.getCatalog();
  },

  async removeIncomeCategory(value: string): Promise<FormsCatalog> {
    const result = await getPostgres().query(
      `
      UPDATE categories SET active = FALSE, updated_at = NOW()
      WHERE category_kind = 'income' AND label = $1 AND active = TRUE
      RETURNING id
    `,
      [value],
    );
    if (!result.rowCount) throw new Error("Income category was not found.");
    return this.getCatalog();
  },

  async renameIncomeCategory(value: string, label: string): Promise<FormsCatalog> {
    const cleanLabel = label.trim();
    if (!cleanLabel) throw new Error("Income category label is required.");
    try {
      const result = await getPostgres().query(
        `
        UPDATE categories SET label = $2, updated_at = NOW()
        WHERE category_kind = 'income' AND label = $1 AND active = TRUE
        RETURNING id
      `,
        [value, cleanLabel],
      );
      if (!result.rowCount) throw new Error("Income category was not found.");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        throw new Error("An income category with that name already exists.");
      }
      throw error;
    }
    return this.getCatalog();
  },
};
