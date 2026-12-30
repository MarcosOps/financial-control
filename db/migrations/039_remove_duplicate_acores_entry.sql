-- The Acores entry of 2024-12-27 already existed in the financial history.
-- Remove only the duplicate row introduced by migration 038; monthly payments remain.
DELETE FROM historical_transactions transaction
USING historical_imports import_batch
WHERE transaction.import_id = import_batch.id
  AND import_batch.source_file = 'FinanciamentoCEF.xlsx'
  AND import_batch.financial_year = 2024
  AND transaction.source_sheet = 'Entrada'
  AND transaction.source_row = 1
  AND transaction.entry_date = DATE '2024-12-27'
  AND transaction.amount_cents = 522078;
