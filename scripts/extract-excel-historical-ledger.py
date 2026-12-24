#!/usr/bin/env python3
"""Extract one year's Income and Expenses rows from a legacy XLSX/XLSM workbook.

The workbook is read directly from its XML archive and is never changed. This
script deliberately emits source labels as they appeared in Excel; the Node
importer applies the maintained catalog mapping and validates every row.
"""
import argparse
import json
from collections import Counter
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PACKAGE_REL_NS = "{http://schemas.openxmlformats.org/package/2006/relationships}"


def column(reference):
    return "".join(character for character in reference if character.isalpha())


def date_from_excel(value):
    try:
        result = (datetime(1899, 12, 30) + timedelta(days=float(value))).date()
        return result if 2000 <= result.year <= 2100 else None
    except (TypeError, ValueError, OverflowError):
        return None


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


def main(workbook_path, financial_year):
    path = Path(workbook_path)
    with ZipFile(path) as archive:
        shared_strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            shared_strings = [
                "".join(node.text or "" for node in item.iter(NS + "t"))
                for item in root.findall(NS + "si")
            ]
        sheets = workbook_sheets(archive)
        if "Income" not in sheets or "Expenses" not in sheets:
            raise SystemExit("Workbook must contain visible Income and Expenses worksheets.")

        def cell_value(cell):
            value = cell.findtext(NS + "v")
            if cell.attrib.get("t") == "s" and value is not None:
                return shared_strings[int(value)]
            if cell.attrib.get("t") == "inlineStr":
                return "".join(node.text or "" for node in cell.iter(NS + "t"))
            return value

        def rows(sheet_name):
            root = ET.fromstring(archive.read(sheets[sheet_name]))
            for row in root.findall(".//" + NS + "sheetData/" + NS + "row"):
                yield int(row.attrib["r"]), {
                    column(cell.attrib["r"]): cell_value(cell)
                    for cell in row.findall(NS + "c")
                }

        income_rows = list(rows("Income"))
        expense_rows = list(rows("Expenses"))
        # 2022 and older use B/D/E for Income and E/G/I for Expenses.
        # Later workbooks use D/E/G and F/G/I respectively.
        legacy_income_layout = any(
            (row.get("B") or "").strip().lower() == "date"
            and (row.get("D") or "").strip().lower() == "category"
            for _, row in income_rows
        )
        legacy_expense_layout = any(
            (row.get("E") or "").strip().lower() == "date"
            and (row.get("G") or "").strip().lower() == "category"
            for _, row in expense_rows
        )
        income_date_column, income_category_column, income_amount_column = (
            ("B", "D", "E") if legacy_income_layout else ("D", "E", "G")
        )
        expense_date_column, expense_category_column, expense_amount_column = (
            ("E", "G", "I") if legacy_expense_layout else ("F", "G", "I")
        )

        income = []
        expense = []
        skipped = Counter()
        for row_number, row in income_rows:
            if row_number < 5:
                continue
            entry_date = date_from_excel(row.get(income_date_column))
            category = (row.get(income_category_column) or "").strip()
            amount_cents = cents(row.get(income_amount_column))
            if not entry_date or entry_date.year != financial_year:
                skipped["income outside requested year or projected"] += 1
                continue
            if not category or amount_cents in (None, 0):
                skipped["income missing category or amount"] += 1
                continue
            income.append({
                "date": entry_date.isoformat(), "category": category,
                "amountCents": amount_cents, "excelRow": row_number,
            })
        for row_number, row in expense_rows:
            if row_number < (5 if legacy_expense_layout else 10):
                continue
            entry_date = date_from_excel(row.get(expense_date_column))
            category = (row.get(expense_category_column) or "").strip()
            original_source = (row.get("N") or "").strip()
            # The 2022 layout predates a payment-source column. It used one
            # RBC card: PMG marks card entries and blank K marks Cash. Its N
            # column contains free-text notes, not a source of payment.
            if legacy_expense_layout:
                source = "RBC" if (row.get("K") or "").strip().lower() in {"pmg", "pg"} else "CASH"
            else:
                # Later workbooks stored Cash as helper code 2 before the
                # source column was consistently populated.
                helper_code = (row.get("M") or "").strip()
                source = original_source or ("CASH" if helper_code == "2" else "")
            amount_cents = cents(row.get(expense_amount_column))
            if not entry_date or entry_date.year != financial_year:
                skipped["expense outside requested year or invalid date"] += 1
                continue
            if not category or amount_cents in (None, 0):
                skipped["expense missing category or amount"] += 1
                continue
            expense.append({
                "date": entry_date.isoformat(), "subcategory": category, "source": source,
                "originalSource": original_source,
                "amountCents": amount_cents,
                "legacyPaid": (row.get("K") or "").strip().lower() in {"pmg", "pg"},
                "excelRow": row_number,
            })
    json.dump({
        "sourceFile": path.name,
        "financialYear": financial_year,
        "income": income,
        "expenses": expense,
        "skipped": dict(skipped),
    }, sys.stdout)


if __name__ == "__main__":
    import sys
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook")
    parser.add_argument("--year", type=int, required=True)
    arguments = parser.parse_args()
    main(arguments.workbook, arguments.year)
