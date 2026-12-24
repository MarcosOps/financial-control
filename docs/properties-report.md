# Properties report

The Properties report reads only expense entries mapped to a property. It
separates mortgage payments from property expenses and works for both active
ledger entries and approved historical imports through `report_transactions`.

`Cash paid` is objective: it is the total of recorded payments. It is not a
market appraisal, equity calculation or profit. `property_valuations` is ready
for future manual/appraisal values; until then the report deliberately labels
the displayed fallback as a provisional value rather than an actual valuation.

Current mappings:

| Property | Mortgage | Expenses |
| --- | --- | --- |
| Acores | Acores Mortgage | Acores Expenses |
| Da Vinci | Da Vinci Mortgage | — |
| Porto Mar | Mortgage Porto Mar | — |
| Pent Haus | Pent Haus Mortgage | Pent Hous Expenses |
