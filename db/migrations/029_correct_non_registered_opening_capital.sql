UPDATE investment_account_opening_capital
SET amount_cents = 500000,
    source_reference = 'User-confirmed initial deposit: $5,000 in 2019'
WHERE account_code = 'NON_REGISTERED'
  AND effective_date = '2019-12-31';
