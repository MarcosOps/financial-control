CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  account_kind TEXT NOT NULL CHECK (account_kind IN ('cash', 'credit_card')),
  currency CHAR(3) NOT NULL DEFAULT 'CAD',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_kind TEXT NOT NULL CHECK (category_kind IN ('expense', 'income')),
  label TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_kind, label)
);

CREATE TABLE opening_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id),
  as_of_date DATE NOT NULL,
  calculated_cents BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, as_of_date)
);

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('expense', 'income')),
  entry_date DATE NOT NULL,
  account_id UUID NOT NULL REFERENCES accounts(id),
  category_id UUID NOT NULL REFERENCES categories(id),
  payment_source TEXT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX transactions_account_date_idx ON transactions (account_id, entry_date);
CREATE INDEX transactions_category_date_idx ON transactions (category_id, entry_date);

CREATE TABLE balance_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id),
  actual_cents BIGINT NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT
);

CREATE INDEX balance_checks_account_checked_at_idx ON balance_checks (account_id, checked_at DESC);
