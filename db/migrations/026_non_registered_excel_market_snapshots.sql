-- Verified historical market values from financial-management-2026.xlsm:
-- Grafic-data AM61:AP68 (year-end) and BK27:BW27 (2026 monthly total Stoks).
-- The Excel snapshot blocks store market value, not an ACB/dividend split per date;
-- those unavailable fields are intentionally zero and are not charted as history.
INSERT INTO investment_account_snapshots (
  account_code, snapshot_date, market_value_cents, book_cost_cents, dividends_cents, quote_coverage
) VALUES
  ('NON_REGISTERED', '2019-12-31', 626499, 0, 0, 0),
  ('NON_REGISTERED', '2020-12-31', 835054, 0, 0, 0),
  ('NON_REGISTERED', '2021-12-31', 1202066, 0, 0, 0),
  ('NON_REGISTERED', '2022-12-31', 770742, 0, 0, 0),
  ('NON_REGISTERED', '2023-12-31', 980000, 0, 0, 0),
  ('NON_REGISTERED', '2024-12-31', 1355579, 0, 0, 0),
  ('NON_REGISTERED', '2025-12-31', 1437818, 0, 0, 0),
  ('NON_REGISTERED', '2026-01-31', 1411280, 0, 0, 0),
  ('NON_REGISTERED', '2026-02-28', 1258163, 0, 0, 0),
  ('NON_REGISTERED', '2026-03-31', 1231678, 0, 0, 0),
  ('NON_REGISTERED', '2026-04-30', 1234391, 0, 0, 0),
  ('NON_REGISTERED', '2026-05-31', 1367799, 0, 0, 0),
  ('NON_REGISTERED', '2026-06-30', 1272159, 0, 0, 0),
  ('NON_REGISTERED', '2026-07-31', 1158377, 0, 0, 0),
  ('NON_REGISTERED', '2026-08-31', 1226595, 0, 0, 0),
  ('NON_REGISTERED', '2026-09-30', 1254147, 0, 0, 0),
  ('NON_REGISTERED', '2026-10-31', 1378445, 0, 0, 0),
  ('NON_REGISTERED', '2026-11-30', 1377418, 0, 0, 0)
ON CONFLICT (account_code, snapshot_date) DO UPDATE SET
  market_value_cents = EXCLUDED.market_value_cents,
  book_cost_cents = EXCLUDED.book_cost_cents,
  dividends_cents = EXCLUDED.dividends_cents,
  quote_coverage = EXCLUDED.quote_coverage,
  updated_at = NOW();
