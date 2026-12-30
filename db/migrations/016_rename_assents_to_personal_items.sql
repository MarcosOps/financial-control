-- Correct the legacy typo while retaining the category id and every linked ledger entry.
UPDATE categories
SET label = 'Personal items', updated_at = NOW()
WHERE category_kind = 'expense'
  AND label = 'Assents';
