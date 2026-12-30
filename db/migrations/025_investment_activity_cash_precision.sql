ALTER TABLE investment_activities
  ADD COLUMN cash_amount NUMERIC(20, 8);

UPDATE investment_activities
SET cash_amount = cash_amount_cents::NUMERIC / 100
WHERE cash_amount IS NULL;
