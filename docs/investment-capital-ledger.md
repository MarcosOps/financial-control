# Investment capital ledger

## Purpose

This ledger is the source of truth for investment capital and lifetime performance.
It does not replace the original Wealthsimple activity import; it records the
accounting meaning of cash leaving an investment account.

```text
Net capital invested in an account
= external contributions
+ transfers received from another investment account
- transfers or withdrawals leaving that account

Lifetime performance
= current account value - net capital invested
```

For all investments combined, an investment-to-investment transfer nets to zero.
Only money that leaves investments for Wealthsimple reduces total invested capital.

## Historical import

The Wealthsimple CSV remains unchanged in `investment_activities` and
`investment_dividends`.

Migration `030_investment_cash_transfer_ledger.sql` creates one interpretation
row for each imported outgoing cash movement:

- An exact positive cash movement with the same amount within three days is an
  `INVESTMENT_ACCOUNT` transfer.
- Otherwise it is inferred as a transfer to `WEALTHSIMPLE`.
- A matching dividend or sale within seven days labels the realized cash as
  `DIVIDEND` or `SALE_PROCEEDS`; otherwise it is `OTHER`.

All historical rows use `affects_cash_balance = false`: they feed investment
reports without replaying old money into today’s Wealthsimple calculated balance.

## Future movements

Use **Transfers → Move realized investment cash to Wealthsimple** after the
dividend or sale is recorded in its investment account.

The action atomically creates:

1. a manual `CASH_MOVEMENT` in the investment account;
2. an `investment_cash_transfers` audit record with its reason;
3. an account transfer to Wealthsimple.

It therefore reduces the investment account’s net capital and increases the
Wealthsimple calculated balance. Cancelling the transfer voids all three records.

## Available-to-trade reconciliation

`investment_trade_cash_adjustments` stores explicit reconciliations of cash that
remains inside a brokerage account. It corrects only the displayed available cash;
it never changes the imported CSV, positions, capital invested or Wealthsimple
cash balance. Future deposits, trades, dividends and transfers are added on top of
the reconciled amount.
