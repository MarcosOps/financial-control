-- Property rental income is intentionally separate from the personal Income
-- ledger and cash accounts. It represents money retained and used locally by
-- the property, in a manually supplied CAD equivalent.
CREATE TABLE property_rental_income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  received_date DATE NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  description TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual')),
  supersedes_income_id UUID REFERENCES property_rental_income(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  void_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX property_rental_income_property_date_idx
  ON property_rental_income (property_id, received_date DESC, created_at DESC)
  WHERE status = 'active';
