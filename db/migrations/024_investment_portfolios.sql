CREATE TABLE investment_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code TEXT NOT NULL CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED')),
  activity_date DATE NOT NULL,
  activity_kind TEXT NOT NULL CHECK (activity_kind IN (
    'BUY', 'SELL', 'FEE', 'TAX', 'RETURN_OF_CAPITAL', 'NON_CASH_DISTRIBUTION',
    'STOCK_DIVIDEND', 'CORPORATE_ACTION', 'CASH_MOVEMENT', 'OTHER'
  )),
  activity_sub_type TEXT,
  description TEXT,
  symbol TEXT CHECK (symbol IS NULL OR symbol = UPPER(symbol)),
  security_name TEXT,
  currency TEXT NOT NULL DEFAULT 'CAD',
  quantity NUMERIC(20, 8),
  unit_price NUMERIC(20, 8),
  commission_cents BIGINT NOT NULL DEFAULT 0,
  cash_amount_cents BIGINT NOT NULL DEFAULT 0,
  source TEXT NOT NULL CHECK (source IN ('manual', 'wealthsimple_import')),
  external_key TEXT UNIQUE,
  supersedes_activity_id UUID REFERENCES investment_activities(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX investment_activities_account_date_idx
  ON investment_activities(account_code, activity_date DESC, created_at DESC);
CREATE INDEX investment_activities_account_symbol_idx
  ON investment_activities(account_code, symbol) WHERE status = 'active';

CREATE TABLE investment_price_quotes (
  symbol TEXT PRIMARY KEY CHECK (symbol = UPPER(symbol)),
  provider_symbol TEXT NOT NULL,
  price NUMERIC(20, 8) NOT NULL CHECK (price >= 0),
  quote_currency TEXT NOT NULL,
  cad_fx_rate NUMERIC(20, 8) NOT NULL DEFAULT 1 CHECK (cad_fx_rate > 0),
  observed_at TIMESTAMPTZ NOT NULL,
  provider TEXT NOT NULL DEFAULT 'twelve_data',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE investment_account_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code TEXT NOT NULL CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED')),
  snapshot_date DATE NOT NULL,
  market_value_cents BIGINT NOT NULL,
  book_cost_cents BIGINT NOT NULL,
  dividends_cents BIGINT NOT NULL,
  quote_coverage INTEGER NOT NULL CHECK (quote_coverage >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(account_code, snapshot_date)
);

CREATE INDEX investment_account_snapshots_account_date_idx
  ON investment_account_snapshots(account_code, snapshot_date);
