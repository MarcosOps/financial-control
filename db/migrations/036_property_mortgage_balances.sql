CREATE TABLE property_mortgage_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  as_of_date DATE NOT NULL,
  balance_cents BIGINT NOT NULL CHECK (balance_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, as_of_date)
);

CREATE INDEX property_mortgage_balances_latest_idx ON property_mortgage_balances(property_id, as_of_date DESC, updated_at DESC);
