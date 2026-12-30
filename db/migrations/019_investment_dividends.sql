CREATE TABLE investment_dividends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  received_date DATE NOT NULL,
  account_code TEXT NOT NULL CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED')),
  symbol TEXT NOT NULL CHECK (symbol = UPPER(symbol)),
  security_name TEXT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  source TEXT NOT NULL CHECK (source IN ('manual', 'wealthsimple_import')),
  external_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX investment_dividends_date_idx
  ON investment_dividends(received_date DESC);
CREATE INDEX investment_dividends_account_date_idx
  ON investment_dividends(account_code, received_date DESC);
CREATE INDEX investment_dividends_symbol_idx
  ON investment_dividends(symbol);
