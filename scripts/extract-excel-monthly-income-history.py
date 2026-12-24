#!/usr/bin/env python3
"""Read the historical monthly Income Chart values from Grafic-data without changing the XLSM."""
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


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

    columns = ["AT", "AU", "AV", "AW", "AX", "AY", "AZ", "BA", "BB", "BC", "BD", "BE"]
    history = []
    for row in range(52, 57):
        year = cells.get(f"AS{row}")
        if not year:
            continue
        history.append({
            "year": int(year),
            "months": [{"month": index + 1, "amountCents": cents(cells[f"{column}{row}"])} for index, column in enumerate(columns)],
        })
    json.dump({"source": "Grafic-data", "history": history}, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-monthly-income-history.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
