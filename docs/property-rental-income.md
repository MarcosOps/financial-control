# Property rental income

Rental income belongs to the property ledger, not to the personal Income
ledger or a personal bank account.

This supports properties whose rent is received and spent locally, including
income converted manually from BRL to CAD before it is entered in the app.

## Entry flow

1. Open **Reports -> Properties**.
2. In **Record property rental income**, select the property, received date,
   manually converted CAD amount and an optional description.
3. Save the entry. It becomes available in the rental-income audit table,
   where it can be corrected or deleted. Corrections and deletion preserve the
   original record as voided for auditability.

## Accounting treatment

For each property:

```text
gross cash paid       = mortgage paid + property expenses
net cash invested     = gross cash paid - rental income
property cash reserve = rental income - gross cash paid
net result if sold    = property equity - net cash invested
```

`property cash reserve` is an analytical measure only. It is not a real
account balance. Recording rent never changes Wealthsimple, RBC, Cash, cards,
Income analytic, reconciliation or personal cash flow.

The Properties report uses rent as a positive dated flow in XIRR. The
Dashboard uses `net cash invested` as the property capital base, while net
worth remains based on current property equity.

## Data model

Migration `040_property_rental_income.sql` creates the independent
`property_rental_income` ledger. Entries are tied to a property and have an
active/voided lifecycle. Existing expense transactions and category mappings
remain untouched.
