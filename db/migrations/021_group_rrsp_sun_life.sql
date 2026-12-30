CREATE TABLE group_rrsp_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribution_date DATE NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('employee_rrsp', 'employer_dpsp', 'manual_rrsp')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX group_rrsp_contributions_date_idx
  ON group_rrsp_contributions (contribution_date DESC, created_at DESC);

CREATE TABLE group_rrsp_balance_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  as_of_date DATE NOT NULL,
  balance_cents BIGINT NOT NULL CHECK (balance_cents >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX group_rrsp_balance_snapshots_date_idx
  ON group_rrsp_balance_snapshots (as_of_date DESC, created_at DESC);
