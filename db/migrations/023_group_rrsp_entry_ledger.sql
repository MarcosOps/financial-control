CREATE TABLE group_rrsp_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_date DATE NOT NULL,
  total_purchased_cents BIGINT NOT NULL CHECK (total_purchased_cents >= 0),
  investment_return_cents BIGINT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('manual', 'excel_retirement_import')),
  external_key TEXT UNIQUE,
  supersedes_entry_id UUID REFERENCES group_rrsp_entries(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX group_rrsp_entries_date_idx
  ON group_rrsp_entries (entry_date DESC, created_at DESC);

INSERT INTO group_rrsp_entries
  (entry_date, total_purchased_cents, investment_return_cents, source, external_key)
SELECT
  snapshot.as_of_date,
  COALESCE((
    SELECT SUM(contribution.amount_cents)
    FROM group_rrsp_contributions contribution
    WHERE contribution.status = 'active'
      AND contribution.external_key IN (
        regexp_replace(snapshot.external_key, '-snapshot$', '') || '-employee',
        regexp_replace(snapshot.external_key, '-snapshot$', '') || '-dpsp'
      )
  ), 0),
  snapshot.period_return_cents,
  'excel_retirement_import',
  regexp_replace(snapshot.external_key, '-snapshot$', '')
FROM group_rrsp_balance_snapshots snapshot
WHERE snapshot.source = 'excel_retirement_import'
ON CONFLICT (external_key) DO NOTHING;
