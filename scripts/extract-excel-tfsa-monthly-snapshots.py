#!/usr/bin/env python3
"""Extract the verified TFSA month-end values from Grafic-data without editing the XLSM.

The workbook's `Grafic-data` sheet stores the consolidated TFSA closing market
value in BK62:BW62: December 2025, then January through November 2026.
"""
import calendar
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
SOURCE_REFERENCE = "Grafic-data BK57:BW62 (Total TFSA)"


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

    if cells.get("BK62") != "Total TFSA":
        raise ValueError("Expected Grafic-data BK62 to contain Total TFSA.")
    expected_headers = ["December", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November"]
    columns = ["BL", "BM", "BN", "BO", "BP", "BQ", "BR", "BS", "BT", "BU", "BV", "BW"]
    headers = [cells.get(f"{column}57") for column in columns]
    if headers != expected_headers:
        raise ValueError(f"Unexpected TFSA monthly headers: {headers!r}")

    snapshots = []
    for index, column in enumerate(columns):
        year = 2025 if index == 0 else 2026
        month = 12 if index == 0 else index
        raw_value = cells.get(f"{column}62")
        if raw_value is None:
            raise ValueError(f"Missing TFSA value in Grafic-data {column}62.")
        value_cents = cents(raw_value)
        if value_cents <= 0:
            raise ValueError(f"TFSA value in Grafic-data {column}62 must be positive.")
        snapshots.append({
            "date": f"{year}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}",
            "marketValueCents": value_cents,
        })

    json.dump({
        "source": "Grafic-data",
        "account": "TFSA",
        "sourceReference": SOURCE_REFERENCE,
        "snapshots": snapshots,
    }, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-excel-tfsa-monthly-snapshots.py /absolute/path/financial-management-2026.xlsm")
    main(sys.argv[1])
