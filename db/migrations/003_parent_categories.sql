CREATE TABLE parent_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_kind TEXT NOT NULL CHECK (category_kind IN ('expense', 'income')),
  label TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_kind, label)
);

INSERT INTO parent_categories (category_kind, label)
VALUES ('expense', 'Uncategorized'), ('income', 'Uncategorized');

ALTER TABLE categories ADD COLUMN parent_category_id UUID;

UPDATE categories AS subcategory
SET parent_category_id = parent_category.id
FROM parent_categories AS parent_category
WHERE parent_category.category_kind = subcategory.category_kind
  AND parent_category.label = 'Uncategorized';

ALTER TABLE categories
  ALTER COLUMN parent_category_id SET NOT NULL,
  ADD CONSTRAINT categories_parent_category_id_fkey
    FOREIGN KEY (parent_category_id) REFERENCES parent_categories(id);

CREATE INDEX categories_parent_category_idx ON categories(parent_category_id);
