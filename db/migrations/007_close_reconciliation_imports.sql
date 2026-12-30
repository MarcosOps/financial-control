ALTER TABLE reconciliation_imports
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'closed')),
  ADD COLUMN closed_at TIMESTAMPTZ;

-- Only the newest pre-existing import per payment source remains in the active view.
WITH newest_import AS (
  SELECT DISTINCT ON (payment_source) id
  FROM reconciliation_imports
  ORDER BY payment_source, created_at DESC
)
UPDATE reconciliation_imports
SET status = 'closed', closed_at = NOW()
WHERE id NOT IN (SELECT id FROM newest_import);

CREATE INDEX reconciliation_imports_active_source_created_idx
  ON reconciliation_imports(payment_source, created_at DESC)
  WHERE status = 'active';
