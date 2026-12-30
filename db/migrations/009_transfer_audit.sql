ALTER TABLE account_transfers
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'voided')),
  ADD COLUMN voided_at TIMESTAMPTZ,
  ADD COLUMN void_reason TEXT;

CREATE INDEX account_transfers_active_date_idx
  ON account_transfers(transfer_date DESC, created_at DESC)
  WHERE status = 'active';
