ALTER TABLE account_transfers DROP CONSTRAINT account_transfers_transfer_kind_check;
ALTER TABLE account_transfers ADD CONSTRAINT account_transfers_transfer_kind_check
  CHECK (transfer_kind IN ('manual', 'reconciliation_payment', 'investment_contribution', 'investment_withdrawal'));

INSERT INTO accounts (code, name, account_kind)
VALUES
  ('INV_NON_REGISTERED', 'Non-registered', 'investment'),
  ('INV_TFSA', 'TFSA (Wealthsimple)', 'investment'),
  ('INV_RRSP_WEALTHSIMPLE', 'RRSP (Wealthsimple)', 'investment'),
  ('INV_CRYPTO', 'Crypto', 'investment')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, account_kind = EXCLUDED.account_kind, active = TRUE;

ALTER TABLE investment_cash_transfers
  ADD COLUMN cash_transfer_id UUID UNIQUE REFERENCES account_transfers(id);
