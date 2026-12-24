#!/usr/bin/env python3
"""Extract RRSP (Wealthsimple) annual closes from Grafic-data without editing the XLSM.

The monthly December/2025 close is preserved as the app source of truth, so
this extractor imports only the preceding 2020–2024 year-end values.
"""
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
SOURCE_REFERENCE = "Grafic-data AM27:AO32 (RRSP Wealthsimple; 2025 preserved from BK60)"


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

    if cells.get("AM27") != "WS":
        raise ValueError("Expected Grafic-data AM27 to contain the Wealthsimple RRSP block.")
    snapshots = []
    for row in range(28, 33):
        year = int(cells[f"AM{row}"])
        value_cents = cents(cells[f"AO{row}"])
        if not 2020 <= year <= 2024 or value_cents <= 0:
            raise ValueError(f"Invalid RRSP annual close in row {row}.")
        snapshots.append({"date": f"{year}-12-31", "marketValueCents": value_cents})

    json.dump({"source": "Grafic-data", "account": "RRSP_WEALTHSIMPLE", "sourceReference": SOURCE_REFERENCE, "snapshots": snapshots}, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-rrsp-wealthsimple-annual-snapshots.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
