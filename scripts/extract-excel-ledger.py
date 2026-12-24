#!/usr/bin/env python3
"""Read the operational Income and Expenses rows from an XLSM and emit JSON.

No workbook is changed. Income uses only rows with an actual date in column D;
future salary projections in column C are deliberately ignored.
"""
import json
import sys
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

def column(ref):
    return "".join(char for char in ref if char.isalpha())

def excel_date(value):
    return (datetime(1899, 12, 30) + timedelta(days=float(value))).date().isoformat()

def cents(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def main(path):
    with ZipFile(path) as archive:
        shared_root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        strings = ["".join(node.text or "" for node in item.iter(NS + "t")) for item in shared_root.findall(NS + "si")]
        def cell_value(cell):
            value = cell.findtext(NS + "v")
            if cell.attrib.get("t") == "s" and value is not None:
                return strings[int(value)]
            if cell.attrib.get("t") == "inlineStr":
                return "".join(node.text or "" for node in cell.iter(NS + "t"))
            return value
        def read_rows(part):
            root = ET.fromstring(archive.read(part))
            for row in root.findall(".//" + NS + "sheetData/" + NS + "row"):
                yield int(row.attrib["r"]), {column(cell.attrib["r"]): cell_value(cell) for cell in row.findall(NS + "c")}
        income = []
        for row_number, row in read_rows("xl/worksheets/sheet4.xml"):
            if row_number < 5 or not row.get("D") or not row.get("E") or row.get("G") is None:
                continue
            income.append({"date": excel_date(row["D"]), "category": row["E"].strip(), "amountCents": cents(row["G"]), "excelRow": row_number})
        source_map = {"CASH": "CASH", "RBC": "RBC", "BMO": "BMO", "WS VISA": "WS_VISA"}
        expenses = []
        for row_number, row in read_rows("xl/worksheets/sheet6.xml"):
            if row_number < 10 or not row.get("F") or not row.get("G") or row.get("I") is None or row.get("N") not in source_map:
                continue
            expenses.append({
                "date": excel_date(row["F"]), "subcategory": row["G"].strip(),
                "source": source_map[row["N"]], "amountCents": cents(row["I"]),
                "legacyPaid": (row.get("K") or "").strip().lower() == "pmg", "excelRow": row_number,
            })
        form_balances = {}
        for row_number, row in read_rows("xl/worksheets/sheet5.xml"):
            if row_number in (5, 6, 7) and row.get("F"):
                form_balances["cash:" + row["F"].strip()] = cents(row.get("G") or 0)
            if row_number in (12, 13, 14) and row.get("F"):
                form_balances["card:" + row["F"].strip()] = cents(row.get("G") or 0)
    json.dump({"income": income, "expenses": expenses, "formBalances": form_balances}, sys.stdout)

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-ledger.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
