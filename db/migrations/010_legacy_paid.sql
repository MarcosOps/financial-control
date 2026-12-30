ALTER TABLE transactions
  ADD COLUMN legacy_paid BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX transactions_legacy_paid_idx
  ON transactions(legacy_paid) WHERE legacy_paid = TRUE;
