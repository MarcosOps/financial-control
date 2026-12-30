CREATE TABLE property_purchase_values (
  property_id UUID PRIMARY KEY REFERENCES properties(id) ON DELETE CASCADE,
  purchase_value_cents BIGINT NOT NULL CHECK (purchase_value_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
