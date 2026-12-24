#!/usr/bin/env python3
"""Extract monthly historical aggregates from the legacy L.Sintetico sheet.

Older workbooks did not keep all income and expense entries in ledger sheets.
For the requested months, this reader emits one auditable aggregate per source
cell (for example L.Sintetico!C12). It reads the XLSX/XLSM XML archive only;
the workbook is never opened for writing or altered.
"""
import argparse
import json
import sys
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PACKAGE_REL_NS = "{http://schemas.openxmlformats.org/package/2006/relationships}"
MONTH_COLUMNS = "CDEFGHIJKLMN"
FORECAST_INCOME_LABELS = {
    "salarios previsao", "salários previsão", "receita prevista", "previsão",
}


def column(reference):
    return "".join(character for character in reference if character.isalpha())


def cents(value):
    try:
        return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except Exception:
        return None


def workbook_sheets(archive):
    workbook = ET.fromstring(archive.read("xl/workbook.xml"))
    relationships = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    targets = {
        relationship.attrib["Id"]: relationship.attrib["Target"]
        for relationship in relationships.findall(PACKAGE_REL_NS + "Relationship")
    }
    return {
        sheet.attrib["name"]: "xl/" + targets[sheet.attrib[REL_NS + "id"]]
        for sheet in workbook.findall(".//" + NS + "sheet")
        if targets.get(sheet.attrib[REL_NS + "id"], "").startswith("worksheets/")
    }


def main(workbook_path, financial_year, through_month):
    path = Path(workbook_path)
    if not 1 <= through_month <= 12:
        raise SystemExit("--through-month must be between 1 and 12.")
    allocations_path = Path(__file__).resolve().parent.parent / "db" / "seeds" / "legacy-monthly-aggregate-allocations.json"
    allocations = json.loads(allocations_path.read_text()) if allocations_path.exists() else {}

    with ZipFile(path) as archive:
        shared_strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            shared_strings = [
                "".join(node.text or "" for node in item.iter(NS + "t"))
                for item in root.findall(NS + "si")
            ]
        sheets = workbook_sheets(archive)
        if "L.Sintetico" not in sheets:
            raise SystemExit("Workbook must contain the L.Sintetico worksheet.")

        def cell_value(cell):
            value = cell.findtext(NS + "v")
            if cell.attrib.get("t") == "s" and value is not None:
                return shared_strings[int(value)]
            if cell.attrib.get("t") == "inlineStr":
                return "".join(node.text or "" for node in cell.iter(NS + "t"))
            return value

        root = ET.fromstring(archive.read(sheets["L.Sintetico"]))
        rows = {
            int(row.attrib["r"]): {
                column(cell.attrib["r"]): cell_value(cell)
                for cell in row.findall(NS + "c")
            }
            for row in root.findall(".//" + NS + "sheetData/" + NS + "row")
        }

    # Legacy templates share the same first summary grid but not the same row
    # numbers. The expense block starts at the first parent label after income;
    # it ends immediately before the investment "Rendimentos" block.
    if not all(rows.get(3, {}).get(MONTH_COLUMNS[index]) for index in range(through_month)):
        raise SystemExit("L.Sintetico first summary grid does not contain the expected month headers.")

    summary_income_row = next(
        (row_number for row_number, row in rows.items()
         if (row.get("A") or "").strip().lower() in {"income", "renda"}),
        None,
    )
    if summary_income_row is None:
        raise SystemExit("L.Sintetico first summary grid does not contain the Income/Renda header.")

    expense_start = next(
        (row_number for row_number in range(summary_income_row + 1, max(rows) + 1)
         if (rows.get(row_number, {}).get("A") or "").strip()
         and row_number > summary_income_row + 1),
        None,
    )
    if expense_start is None:
        raise SystemExit("L.Sintetico does not contain an expense summary block after income.")

    investment_row = next(
        (row_number for row_number in range(expense_start + 1, max(rows) + 1)
         if (rows.get(row_number, {}).get("A") or "").strip().lower() in {"rendimentos", "income from investments"}),
        None,
    )
    if investment_row is None:
        raise SystemExit("L.Sintetico does not contain the expected investment block after expenses.")
    expense_end = investment_row - 2

    income = []
    for row_number in range(summary_income_row + 1, expense_start):
        label = (rows.get(row_number, {}).get("B") or "").strip()
        if not label or label.lower() in FORECAST_INCOME_LABELS:
            continue
        for month in range(1, through_month + 1):
            cell = MONTH_COLUMNS[month - 1]
            amount_cents = cents(rows[row_number].get(cell))
            if amount_cents in (None, 0):
                continue
            income.append({
                "date": date(financial_year, month, 1).isoformat(),
                "category": label,
                "amountCents": amount_cents,
                "excelRow": row_number * 100 + month,
                "sourceSheet": "L.Sintetico (monthly aggregate)",
                "sourceCell": f"{cell}{row_number}",
            })

    expenses = []
    for row_number in range(expense_start, expense_end + 1):
        row = rows.get(row_number, {})
        # Parent category totals live in column A. A leaf row has its recorded
        # subcategory in B. This intentionally preserves duplicate labels on
        # separate rows because both contribute to the Excel total.
        label = (row.get("B") or "").strip()
        if not label:
            continue
        for month in range(1, through_month + 1):
            cell = MONTH_COLUMNS[month - 1]
            amount_cents = cents(row.get(cell))
            if amount_cents in (None, 0):
                continue
            allocations_for_cell = (
                allocations.get(path.name, {}).get("expenses", {}).get(label, {})
                .get(f"{financial_year}-{month:02d}")
            )
            if allocations_for_cell:
                replace_source_total = f"{financial_year}-{month:02d}" in (
                    allocations.get("_options", {}).get("replaceSourceTotals", {})
                    .get(path.name, {}).get("expenses", {}).get(label, [])
                )
                if (not replace_source_total
                        and sum(item["amountCents"] for item in allocations_for_cell) != amount_cents):
                    raise SystemExit(
                        f"Allocation for L.Sintetico!{cell}{row_number} does not equal its source amount."
                    )
                expense_parts = allocations_for_cell
            else:
                expense_parts = [{"subcategory": label, "amountCents": amount_cents}]
            for part_index, part in enumerate(expense_parts, start=1):
                expenses.append({
                    "date": date(financial_year, month, 1).isoformat(),
                    "subcategory": part["subcategory"],
                    "originalSubcategory": label,
                    "source": "HISTORICAL_AGGREGATE",
                    "originalSource": "L.Sintetico monthly aggregate",
                    "amountCents": part["amountCents"],
                    "legacyPaid": False,
                    # One source cell may legitimately become several user-
                    # approved categories. Keep a deterministic unique key.
                    "excelRow": row_number * 1000 + month * 10 + part_index,
                    "sourceSheet": "L.Sintetico (monthly aggregate)",
                    "sourceCell": f"{cell}{row_number}",
                })

    json.dump({
        "sourceFile": f"{path.name}: L.Sintetico Jan-{through_month:02d}",
        "financialYear": financial_year,
        "income": income,
        "expenses": expenses,
        "skipped": {
            "scope": f"Monthly aggregate cells from January through month {through_month}; no individual ledger rows available.",
        },
    }, sys.stdout)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook")
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--through-month", type=int, default=7)
    arguments = parser.parse_args()
    main(arguments.workbook, arguments.year, arguments.through_month)
