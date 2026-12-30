ALTER TABLE group_rrsp_contributions
  ADD COLUMN external_key TEXT UNIQUE;

ALTER TABLE group_rrsp_balance_snapshots
  ADD COLUMN period_return_cents BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'excel_retirement_import')),
  ADD COLUMN external_key TEXT UNIQUE;
