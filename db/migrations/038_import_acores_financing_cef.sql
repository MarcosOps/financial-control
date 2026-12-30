-- Missing Acores financing payments from FinanciamentoCEF.xlsx.
-- Source amounts are BRL; converted at the user-approved fixed rate of
-- CAD 1.00 = BRL 3.85 and rounded to the nearest Canadian cent.
-- Historical imports intentionally feed reports/property equity without
-- replaying old cash movements into the current calculated account balance.

INSERT INTO historical_imports (source_file, financial_year)
VALUES
  ('FinanciamentoCEF.xlsx', 2024),
  ('FinanciamentoCEF.xlsx', 2025),
  ('FinanciamentoCEF.xlsx', 2026)
ON CONFLICT (source_file, financial_year) DO NOTHING;

WITH source_import AS (
  SELECT id, financial_year
  FROM historical_imports
  WHERE source_file = 'FinanciamentoCEF.xlsx'
    AND financial_year IN (2024, 2025, 2026)
), mortgage_category AS (
  SELECT category.id
  FROM categories category
  JOIN parent_categories parent ON parent.id = category.parent_category_id
  WHERE parent.label = 'PROPERTIES'
    AND category.label = 'Acores Mortgage'
), missing_payment (financial_year, source_sheet, source_row, entry_date, amount_cents, original_source) AS (
  VALUES
    -- R$20,100.00 / 3.85 = CAD$5,220.78: Acores entry on 2024-12-27.
    (2024, 'Entrada',       1, DATE '2024-12-27', 522078::BIGINT, 'Acores entry: BRL 20,100.00 / 3.85'),
    -- "Parcela Marcos" from Parcelas2025, only months without a mortgage entry.
    (2025, 'Parcelas2025', 20, DATE '2025-06-25',  18592::BIGINT, 'Parcela Marcos: BRL 715.7890909 / 3.85'),
    (2025, 'Parcelas2025', 22, DATE '2025-08-25',  18587::BIGINT, 'Parcela Marcos: BRL 715.5856566 / 3.85'),
    -- "Parcela Marcos" from Parcelas2026, after voided legacy attempts.
    (2026, 'Parcelas2026', 18, DATE '2026-01-26',  18606::BIGINT, 'Parcela Marcos: BRL 716.3405051 / 3.85'),
    (2026, 'Parcelas2026', 19, DATE '2026-02-25',  18604::BIGINT, 'Parcela Marcos: BRL 716.2387879 / 3.85')
)
INSERT INTO historical_transactions (
  import_id,
  source_sheet,
  source_row,
  entry_kind,
  entry_date,
  category_id,
  payment_source,
  amount_cents,
  legacy_paid,
  original_category_label,
  original_source
)
SELECT
  source_import.id,
  missing_payment.source_sheet,
  missing_payment.source_row,
  'expense',
  missing_payment.entry_date,
  mortgage_category.id,
  'CASH',
  missing_payment.amount_cents,
  FALSE,
  'Acores Mortgage',
  missing_payment.original_source
FROM missing_payment
JOIN source_import ON source_import.financial_year = missing_payment.financial_year
CROSS JOIN mortgage_category
ON CONFLICT (import_id, source_sheet, source_row) DO NOTHING;
