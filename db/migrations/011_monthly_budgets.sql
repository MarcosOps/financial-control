CREATE TABLE monthly_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_category_id UUID NOT NULL REFERENCES parent_categories(id),
  budget_month DATE NOT NULL CHECK (EXTRACT(DAY FROM budget_month) = 1),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parent_category_id, budget_month)
);

CREATE INDEX monthly_budgets_month_idx ON monthly_budgets(budget_month);
