CREATE TABLE account_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_date DATE NOT NULL DEFAULT CURRENT_DATE,
  from_account_id UUID NOT NULL REFERENCES accounts(id),
  to_account_id UUID NOT NULL REFERENCES accounts(id),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  transfer_kind TEXT NOT NULL CHECK (transfer_kind IN ('manual', 'reconciliation_payment')),
  reconciliation_line_id UUID UNIQUE REFERENCES reconciliation_lines(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_account_id <> to_account_id)
);

CREATE INDEX account_transfers_from_date_idx ON account_transfers(from_account_id, transfer_date DESC);
CREATE INDEX account_transfers_to_date_idx ON account_transfers(to_account_id, transfer_date DESC);
