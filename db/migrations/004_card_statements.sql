CREATE TABLE card_statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id),
  closed_balance_cents BIGINT NOT NULL CHECK (closed_balance_cents >= 0),
  closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX card_statements_account_closed_at_idx
  ON card_statements(account_id, closed_at DESC);
