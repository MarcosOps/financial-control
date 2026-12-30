DROP VIEW report_transactions;

CREATE VIEW report_transactions AS
  SELECT id, entry_kind, entry_date, category_id, payment_source, amount_cents, legacy_paid,
    'ledger'::TEXT AS report_source
  FROM transactions
  WHERE status = 'active'
  UNION ALL
  SELECT historical.id, historical.entry_kind, historical.entry_date, historical.category_id,
    historical.payment_source, historical.amount_cents, historical.legacy_paid,
    'historical_import'::TEXT AS report_source
  FROM historical_transactions historical
  JOIN historical_imports import_batch ON import_batch.id = historical.import_id
  WHERE import_batch.status = 'active';
