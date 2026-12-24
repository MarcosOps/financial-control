# Categories and subcategories

The original **expense** labels imported into Forms, such as `Bus pass`, `Cab`
and `Car Gas`, are **subcategories**. A parent category is the reporting level:

```text
Transportation
  Bus pass
  Cab
  Car Gas
```

## Daily use

The expense form shows one selector, **Subcategory**. Selecting `Bus pass`
stores the transaction against that subcategory. Its parent category is
resolved by the database, so reports can total `Transportation` without asking
for a second input during daily entry.

Income is different: `Salary 1`, `Bonus` and similar values are a flat list of
final **income categories**. They do not have a parent category or
subcategories.

## Catalog use

The Catalog page has two levels for Expenses:

1. Create parent categories, such as `Transportation`.
2. Move existing subcategories to their parent using the selector on each row.
3. Create a new subcategory already attached to a parent category.

`Uncategorized` exists for expenses and cannot be removed. It is the safe
destination for imported expense labels that have not yet been classified.

## Initial Excel mapping

The initial mapping is versioned in
[`expense-taxonomy.json`](../db/seeds/expense-taxonomy.json). It was extracted
from the parent columns in `Index` and confirmed against the reporting groups
in `L.Sintetico`. Running `npm run db:seed` creates these parent categories and
links every existing expense subcategory when it is still `Uncategorized`.
It does not overwrite a subcategory you already moved in the Catalog.

## Historical behavior

A transaction stores the subcategory only. The parent category is obtained
from the current subcategory mapping. Therefore moving `Bus pass` from
`Uncategorized` to `Transportation` changes the category used by reports for
both old and future `Bus pass` transactions. The transaction date, amount,
account and subcategory name are never changed by that operation.

This is intentional for the current migration because it lets you correct the
taxonomy once without rewriting financial entries. If a future need requires
historical category snapshots, that will be an explicit migration with a
separate audit decision.
