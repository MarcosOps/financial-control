#!/usr/bin/env python3
"""Read the yearly Balance of Years source from Grafic-data without changing the XLSM.

The output represents the existing Excel chart inputs only:
annual income, annual savings, and the core expense groups used by Balance of Years.
"""
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def column(ref):
    return "".join(char for char in ref if char.isalpha())


def cents(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def main(path):
    with ZipFile(path) as archive:
        shared_root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        strings = ["".join(node.text or "" for node in item.iter(NS + "t")) for item in shared_root.findall(NS + "si")]
        root = ET.fromstring(archive.read("xl/worksheets/sheet28.xml"))
        cells = {}
        for cell in root.findall(".//" + NS + "sheetData/" + NS + "row/" + NS + "c"):
            value = cell.findtext(NS + "v")
            if cell.attrib.get("t") == "s" and value is not None:
                value = strings[int(value)]
            cells[cell.attrib["r"]] = value

    columns = ["AU", "AV", "AW", "AX", "AY", "AZ", "BA", "BB", "BC", "BD", "BE", "BF", "BG"]
    years = [(int(cells[f"{col}5"]), col) for col in columns if cells.get(f"{col}5")]
    savings_by_year = {
        int(cells[f"AF{row}"]): cents(cells[f"AH{row}"])
        for row in range(40, 53)
        if cells.get(f"AF{row}") and cells.get(f"AH{row}") is not None
    }
    category_rows = range(18, 24)
    history = []
    for year, col in years:
        categories = []
        for row in category_rows:
            label = (cells.get(f"AT{row}") or "").strip()
            amount = cells.get(f"{col}{row}")
            if label and amount not in (None, ""):
                categories.append({"category": label, "amountCents": cents(amount)})
        history.append({
            "year": year,
            "incomeCents": cents(cells[f"{col}24"]),
            "savingsCents": savings_by_year[year],
            "categories": categories,
        })
    json.dump({"source": "Grafic-data", "history": history}, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-annual-history.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
