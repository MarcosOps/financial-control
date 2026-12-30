CREATE TABLE annual_financial_history (
  financial_year SMALLINT PRIMARY KEY CHECK (financial_year BETWEEN 1900 AND 2100),
  income_cents BIGINT NOT NULL,
  savings_cents BIGINT NOT NULL,
  source TEXT NOT NULL DEFAULT 'excel_grafic_data',
  source_reference TEXT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE annual_category_spending_history (
  financial_year SMALLINT NOT NULL REFERENCES annual_financial_history(financial_year) ON DELETE CASCADE,
  parent_category_label TEXT NOT NULL,
  amount_cents BIGINT NOT NULL,
  source TEXT NOT NULL DEFAULT 'excel_grafic_data',
  source_reference TEXT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (financial_year, parent_category_label)
);

CREATE INDEX annual_category_spending_history_category_year_idx
  ON annual_category_spending_history(parent_category_label, financial_year);
