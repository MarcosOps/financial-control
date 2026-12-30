CREATE TABLE annual_budget_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_category_id UUID NOT NULL REFERENCES parent_categories(id),
  budget_year INTEGER NOT NULL CHECK (budget_year BETWEEN 2000 AND 2100),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parent_category_id, budget_year)
);

CREATE INDEX annual_budget_targets_year_idx ON annual_budget_targets(budget_year);
