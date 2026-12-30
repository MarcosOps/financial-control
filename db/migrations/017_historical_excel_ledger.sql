CREATE TABLE historical_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_file TEXT NOT NULL,
  financial_year INTEGER NOT NULL CHECK (financial_year BETWEEN 2000 AND 2100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_file, financial_year)
);

CREATE TABLE historical_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_id UUID NOT NULL REFERENCES historical_imports(id),
  source_sheet TEXT NOT NULL,
  source_row INTEGER NOT NULL CHECK (source_row > 0),
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('income', 'expense')),
  entry_date DATE NOT NULL,
  category_id UUID NOT NULL REFERENCES categories(id),
  payment_source TEXT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents <> 0),
  legacy_paid BOOLEAN NOT NULL DEFAULT FALSE,
  original_category_label TEXT NOT NULL,
  original_source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (import_id, source_sheet, source_row)
);

CREATE INDEX historical_transactions_date_idx ON historical_transactions(entry_date);
CREATE INDEX historical_transactions_category_date_idx ON historical_transactions(category_id, entry_date);

CREATE VIEW report_transactions AS
  SELECT id, entry_kind, entry_date, category_id, payment_source, amount_cents, legacy_paid
  FROM transactions
  WHERE status = 'active'
  UNION ALL
  SELECT historical.id, historical.entry_kind, historical.entry_date, historical.category_id,
    historical.payment_source, historical.amount_cents, historical.legacy_paid
  FROM historical_transactions historical
  JOIN historical_imports import_batch ON import_batch.id = historical.import_id
  WHERE import_batch.status = 'active';
