#!/usr/bin/env python3
"""Extract historical TFSA year-end closes from Grafic-data without editing the XLSM.

`AM50:AO56` is the TFSA Performance life table. December 2025 is deliberately
excluded because the more precise monthly close in BK62 is already the source
of truth for that year in the app.
"""
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
SOURCE_REFERENCE = "Grafic-data AM50:AO55 (TFSA Performance life; 2025 preserved from BK62)"


def cents(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def main(path):
    with ZipFile(path) as archive:
        strings_root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        strings = ["".join(node.text or "" for node in item.iter(NS + "t")) for item in strings_root.findall(NS + "si")]
        root = ET.fromstring(archive.read("xl/worksheets/sheet28.xml"))
        cells = {}
        for cell in root.findall(".//" + NS + "sheetData/" + NS + "row/" + NS + "c"):
            value = cell.findtext(NS + "v")
            if cell.attrib.get("t") == "s" and value is not None:
                value = strings[int(value)]
            cells[cell.attrib["r"]] = value

    if cells.get("AM48") != "TFSA Performance life":
        raise ValueError("Expected Grafic-data AM48 to contain TFSA Performance life.")

    snapshots = []
    for row in range(50, 56):
        year = int(cells[f"AM{row}"])
        value_cents = cents(cells[f"AO{row}"])
        if not 2019 <= year <= 2024 or value_cents <= 0:
            raise ValueError(f"Invalid TFSA annual close in row {row}.")
        snapshots.append({"date": f"{year}-12-31", "marketValueCents": value_cents})

    json.dump({
        "source": "Grafic-data",
        "account": "TFSA",
        "sourceReference": SOURCE_REFERENCE,
        "snapshots": snapshots,
    }, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-tfsa-annual-snapshots.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
