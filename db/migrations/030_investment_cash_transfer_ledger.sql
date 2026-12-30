-- A cash movement in a brokerage export does not identify its destination.
-- Preserve the original activity and record the accounting interpretation separately.
-- Historical rows never alter the current Wealthsimple cash balance because that
-- balance already starts from a later opening balance.
CREATE TABLE investment_cash_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_activity_id UUID NOT NULL UNIQUE REFERENCES investment_activities(id),
  transfer_date DATE NOT NULL,
  from_account_code TEXT NOT NULL CHECK (from_account_code IN ('NON_REGISTERED', 'TFSA', 'RRSP_WEALTHSIMPLE', 'CRYPTO')),
  destination_kind TEXT NOT NULL CHECK (destination_kind IN ('WEALTHSIMPLE', 'INVESTMENT_ACCOUNT')),
  destination_account_code TEXT NOT NULL CHECK (destination_account_code IN ('WEALTHSIMPLE', 'NON_REGISTERED', 'TFSA', 'RRSP_WEALTHSIMPLE', 'CRYPTO')),
  matched_destination_activity_id UUID REFERENCES investment_activities(id),
  realization_kind TEXT NOT NULL CHECK (realization_kind IN ('DIVIDEND', 'SALE_PROCEEDS', 'OTHER')),
  inference_method TEXT NOT NULL CHECK (inference_method IN ('exact_cash_pair', 'unmatched_withdrawal', 'manual')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  affects_cash_balance BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL CHECK (source IN ('wealthsimple_import', 'manual')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided')),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (destination_kind = 'WEALTHSIMPLE' AND destination_account_code = 'WEALTHSIMPLE')
    OR (destination_kind = 'INVESTMENT_ACCOUNT' AND destination_account_code <> 'WEALTHSIMPLE')
  )
);

CREATE INDEX investment_cash_transfers_from_date_idx
  ON investment_cash_transfers(from_account_code, transfer_date DESC)
  WHERE status = 'active';

CREATE INDEX investment_cash_transfers_destination_activity_idx
  ON investment_cash_transfers(matched_destination_activity_id)
  WHERE status = 'active' AND matched_destination_activity_id IS NOT NULL;

-- Import only genuine outgoing cash movements. Exact positive counterparts within
-- three days are investment-to-investment movements; unmatched withdrawals are
-- retained as inferred transfers to Wealthsimple for review.
WITH outgoing AS (
  SELECT activity.id, activity.account_code, activity.activity_date, activity.cash_amount_cents
  FROM investment_activities activity
  WHERE activity.status = 'active'
    AND activity.activity_kind = 'CASH_MOVEMENT'
    AND activity.cash_amount_cents < 0
    AND (
      activity.description = 'Withdrawal'
      OR activity.description LIKE 'Withdrawal (%'
      OR activity.description LIKE 'Money transfer out%'
    )
), classified AS (
  SELECT outgoing.*,
    counterpart.id AS counterpart_id,
    counterpart.account_code AS counterpart_account_code,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM investment_dividends dividend
        WHERE dividend.status = 'active'
          AND dividend.account_code = outgoing.account_code
          AND dividend.amount_cents = ABS(outgoing.cash_amount_cents)
          AND dividend.received_date BETWEEN outgoing.activity_date - 7 AND outgoing.activity_date + 7
      ) THEN 'DIVIDEND'
      WHEN EXISTS (
        SELECT 1 FROM investment_activities sale
        WHERE sale.status = 'active'
          AND sale.account_code = outgoing.account_code
          AND sale.activity_kind = 'SELL'
          AND sale.cash_amount_cents = ABS(outgoing.cash_amount_cents)
          AND sale.activity_date BETWEEN outgoing.activity_date - 7 AND outgoing.activity_date + 7
      ) THEN 'SALE_PROCEEDS'
      ELSE 'OTHER'
    END AS realization_kind
  FROM outgoing
  LEFT JOIN LATERAL (
    SELECT incoming.id, incoming.account_code
    FROM investment_activities incoming
    WHERE incoming.status = 'active'
      AND incoming.activity_kind = 'CASH_MOVEMENT'
      AND incoming.cash_amount_cents = ABS(outgoing.cash_amount_cents)
      AND incoming.id <> outgoing.id
      AND incoming.activity_date BETWEEN outgoing.activity_date - 3 AND outgoing.activity_date + 3
    ORDER BY
      CASE WHEN incoming.account_code <> outgoing.account_code THEN 0 ELSE 1 END,
      ABS(incoming.activity_date - outgoing.activity_date),
      incoming.created_at,
      incoming.id
    LIMIT 1
  ) counterpart ON TRUE
)
INSERT INTO investment_cash_transfers (
  source_activity_id, transfer_date, from_account_code,
  destination_kind, destination_account_code, matched_destination_activity_id,
  realization_kind, inference_method, amount_cents, affects_cash_balance, source
)
SELECT
  id,
  activity_date,
  account_code,
  CASE WHEN counterpart_id IS NULL THEN 'WEALTHSIMPLE' ELSE 'INVESTMENT_ACCOUNT' END,
  COALESCE(counterpart_account_code, 'WEALTHSIMPLE'),
  counterpart_id,
  realization_kind,
  CASE WHEN counterpart_id IS NULL THEN 'unmatched_withdrawal' ELSE 'exact_cash_pair' END,
  ABS(cash_amount_cents),
  FALSE,
  'wealthsimple_import'
FROM classified;
