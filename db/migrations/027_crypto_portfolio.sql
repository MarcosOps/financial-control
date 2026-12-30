ALTER TABLE investment_activities
  DROP CONSTRAINT investment_activities_account_code_check,
  ADD CONSTRAINT investment_activities_account_code_check
    CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED', 'CRYPTO'));

ALTER TABLE investment_activities
  DROP CONSTRAINT investment_activities_source_check,
  ADD CONSTRAINT investment_activities_source_check
    CHECK (source IN ('manual', 'wealthsimple_import', 'excel_import'));

ALTER TABLE investment_account_snapshots
  DROP CONSTRAINT investment_account_snapshots_account_code_check,
  ADD CONSTRAINT investment_account_snapshots_account_code_check
    CHECK (account_code IN ('TFSA', 'RRSP_WEALTHSIMPLE', 'NON_REGISTERED', 'CRYPTO'));

-- The CRYPTO workbook no longer retains usable names for every historical row.
-- Seed only the three verified active positions from its top summary; their
-- description makes the opening-balance nature explicit and keeps the later
-- detailed ledger import separate and auditable.
INSERT INTO investment_activities
  (account_code, activity_date, activity_kind, description, symbol, security_name,
   currency, quantity, unit_price, commission_cents, cash_amount_cents, cash_amount,
   source, external_key)
VALUES
  ('CRYPTO', '2026-12-21', 'BUY', 'Opening position imported from CRYPTO summary', 'ETH', 'Ethereum', 'CAD', 3.21261199, 1851.57932479, 0, -594825, -5948.25, 'excel_import', 'excel-crypto-summary:eth:2026-12-21'),
  ('CRYPTO', '2026-12-21', 'BUY', 'Opening position imported from CRYPTO summary', 'XRP', 'XRP', 'CAD', 4319.52573033, 0.61610777, 0, -266129, -2661.29, 'excel_import', 'excel-crypto-summary:xrp:2026-12-21'),
  ('CRYPTO', '2026-12-21', 'BUY', 'Opening position imported from CRYPTO summary', 'BTC', 'Bitcoin', 'CAD', 0.17219577, 42192.00652660, 0, -726528, -7265.28, 'excel_import', 'excel-crypto-summary:btc:2026-12-21')
ON CONFLICT (external_key) DO NOTHING;

-- Verified Crypto Performance life values from CRYPTO!L16:N18.
INSERT INTO investment_account_snapshots
  (account_code, snapshot_date, market_value_cents, book_cost_cents, dividends_cents, quote_coverage)
VALUES
  ('CRYPTO', '2022-12-31', 770742, 0, 0, 0),
  ('CRYPTO', '2023-12-31', 980000, 0, 0, 0),
  ('CRYPTO', '2024-12-31', 925836, 0, 0, 0)
ON CONFLICT (account_code, snapshot_date) DO UPDATE SET
  market_value_cents = EXCLUDED.market_value_cents,
  book_cost_cents = EXCLUDED.book_cost_cents,
  dividends_cents = EXCLUDED.dividends_cents,
  quote_coverage = EXCLUDED.quote_coverage,
  updated_at = NOW();
