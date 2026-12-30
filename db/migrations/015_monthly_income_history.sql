CREATE TABLE monthly_income_history (
  financial_year SMALLINT NOT NULL CHECK (financial_year BETWEEN 1900 AND 2100),
  financial_month SMALLINT NOT NULL CHECK (financial_month BETWEEN 1 AND 12),
  amount_cents BIGINT NOT NULL,
  source TEXT NOT NULL DEFAULT 'excel_grafic_data',
  source_reference TEXT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (financial_year, financial_month)
);
