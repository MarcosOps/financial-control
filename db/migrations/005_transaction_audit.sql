ALTER TABLE transactions
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'voided')),
  ADD COLUMN voided_at TIMESTAMPTZ,
  ADD COLUMN void_reason TEXT,
  ADD COLUMN replaced_by_transaction_id UUID REFERENCES transactions(id);

CREATE INDEX transactions_active_entry_date_idx
  ON transactions(entry_kind, entry_date DESC)
  WHERE status = 'active';
