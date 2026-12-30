CREATE TABLE reconciliation_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  payment_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reconciliation_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_id UUID NOT NULL REFERENCES reconciliation_imports(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  transaction_date DATE,
  post_date DATE,
  transaction_type TEXT,
  details TEXT NOT NULL DEFAULT '',
  amount_cents BIGINT NOT NULL,
  currency CHAR(3),
  transaction_id UUID REFERENCES transactions(id),
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (import_id, line_number)
);

CREATE INDEX reconciliation_imports_source_created_idx
  ON reconciliation_imports(payment_source, created_at DESC);
CREATE INDEX reconciliation_lines_import_idx ON reconciliation_lines(import_id);
CREATE UNIQUE INDEX reconciliation_lines_transaction_once_idx
  ON reconciliation_lines(transaction_id) WHERE transaction_id IS NOT NULL;
