-- Reconciliation baselines supplied from the actual brokerage balances.
-- Keep imported CSV data immutable and make any correction auditable.
CREATE TABLE investment_trade_cash_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code TEXT NOT NULL CHECK (account_code IN ('NON_REGISTERED', 'TFSA', 'RRSP_WEALTHSIMPLE', 'CRYPTO')),
  effective_date DATE NOT NULL,
  amount_cents BIGINT NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('manual_reconciliation')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(account_code, effective_date, reason)
);

-- Targets confirmed from the actual account cash balances on 2026-12-22.
-- Current import-derived cash: Non-registered -$4.15, TFSA -$14.67,
-- RRSP (Wealthsimple) -$0.25, Crypto $0.00.
INSERT INTO investment_trade_cash_adjustments
  (account_code, effective_date, amount_cents, reason, source)
VALUES
  ('NON_REGISTERED', '2026-12-22', 417, 'Actual available-to-trade reconciliation: target $0.02', 'manual_reconciliation'),
  ('TFSA', '2026-12-22', 1468, 'Actual available-to-trade reconciliation: target $0.01', 'manual_reconciliation'),
  ('RRSP_WEALTHSIMPLE', '2026-12-22', 31, 'Actual available-to-trade reconciliation: target $0.06', 'manual_reconciliation')
ON CONFLICT (account_code, effective_date, reason) DO NOTHING;
