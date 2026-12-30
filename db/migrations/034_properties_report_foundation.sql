CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE property_category_mappings (
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  cost_kind TEXT NOT NULL CHECK (cost_kind IN ('mortgage', 'property_expense')),
  PRIMARY KEY (property_id, category_id)
);

-- A valuation is intentionally independent from cash paid. Until the user
-- records an evidence-based valuation, reports show only the paid cash total.
CREATE TABLE property_valuations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  valuation_date DATE NOT NULL,
  value_cents BIGINT NOT NULL CHECK (value_cents >= 0),
  valuation_kind TEXT NOT NULL DEFAULT 'manual' CHECK (valuation_kind IN ('manual', 'appraisal', 'estimate')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX property_valuations_latest_idx ON property_valuations(property_id, valuation_date DESC, created_at DESC);

INSERT INTO properties (code, name)
VALUES
  ('ACORES', 'Acores'),
  ('DA_VINCI', 'Da Vinci'),
  ('PORTO_MAR', 'Porto Mar'),
  ('PENT_HAUS', 'Pent Haus')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, active = TRUE, updated_at = NOW();

WITH requested_mapping (property_code, category_label, cost_kind) AS (
  VALUES
    ('ACORES', 'Acores Expenses', 'property_expense'),
    ('ACORES', 'Acores Mortgage', 'mortgage'),
    ('DA_VINCI', 'Da Vinci Mortgage', 'mortgage'),
    ('PORTO_MAR', 'Mortgage Porto Mar', 'mortgage'),
    ('PENT_HAUS', 'Pent Haus Mortgage', 'mortgage'),
    ('PENT_HAUS', 'Pent Hous Expenses', 'property_expense')
)
INSERT INTO property_category_mappings (property_id, category_id, cost_kind)
SELECT property.id, category.id, requested_mapping.cost_kind
FROM requested_mapping
JOIN properties property ON property.code = requested_mapping.property_code
JOIN categories category ON category.label = requested_mapping.category_label
JOIN parent_categories parent ON parent.id = category.parent_category_id
WHERE parent.label = 'PROPERTIES'
ON CONFLICT (property_id, category_id) DO UPDATE SET cost_kind = EXCLUDED.cost_kind;
