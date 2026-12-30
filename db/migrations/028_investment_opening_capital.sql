CREATE TABLE investment_account_opening_capital (
  account_code TEXT NOT NULL CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED', 'CRYPTO')),
  effective_date DATE NOT NULL,
  amount_cents BIGINT NOT NULL,
  source TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  PRIMARY KEY (account_code, effective_date)
);

-- Verified capital that predates the imported activity ledger.
INSERT INTO investment_account_opening_capital (
  account_code, effective_date, amount_cents, source, source_reference
) VALUES
  ('NON_REGISTERED', '2019-12-31', 508400, 'excel_grafic_data', 'Grafic-data AN61: historical net deposit'),
  ('CRYPTO', '2026-12-21', 1587482, 'excel_crypto_summary', 'CRYPTO D5:D7: verified opening purchases')
ON CONFLICT (account_code, effective_date) DO NOTHING;
