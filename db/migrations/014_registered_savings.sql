ALTER TABLE accounts DROP CONSTRAINT accounts_account_kind_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_account_kind_check
  CHECK (account_kind IN ('cash', 'credit_card', 'investment'));

INSERT INTO accounts (code, name, account_kind)
VALUES
  ('TFSA', 'TFSA', 'investment'),
  ('RRSP', 'RRSP', 'investment')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, account_kind = EXCLUDED.account_kind, active = TRUE;

ALTER TABLE account_transfers DROP CONSTRAINT account_transfers_transfer_kind_check;
ALTER TABLE account_transfers ADD CONSTRAINT account_transfers_transfer_kind_check
  CHECK (transfer_kind IN ('manual', 'reconciliation_payment', 'investment_contribution'));

CREATE TABLE investment_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribution_date DATE NOT NULL,
  registered_account_id UUID NOT NULL REFERENCES accounts(id),
  direction TEXT NOT NULL CHECK (direction IN ('contribution', 'withdrawal')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  transfer_id UUID UNIQUE REFERENCES account_transfers(id),
  source TEXT NOT NULL CHECK (source IN ('manual', 'wealthsimple_import')),
  external_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX investment_contributions_date_idx ON investment_contributions(contribution_date DESC);
