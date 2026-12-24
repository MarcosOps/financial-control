#!/usr/bin/env python3
"""Extract Group RRSP history from the RETIREMENT worksheet without editing the XLSM."""

import datetime as dt
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile


if len(sys.argv) != 2:
    raise SystemExit("Usage: extract-group-rrsp-retirement.py <financial-management.xlsm>")

workbook = sys.argv[1]
namespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
tag = lambda name: f"{{{namespace}}}{name}"


def value_or_zero(cells, column):
    raw = cells.get(column)
    return float(raw) if raw not in (None, "") else 0.0


with zipfile.ZipFile(workbook) as archive:
    # RETIREMENT is sheet33 in the reviewed workbook. The row and column model is
    # intentional and validated by the importer totals before writing to PostgreSQL.
    sheet = ET.fromstring(archive.read("xl/worksheets/sheet33.xml"))
    records = []
    cumulative_contributions = 0.0
    cumulative_return = 0.0

    raw_rows = []
    for row in sheet.findall(f".//{tag('sheetData')}/{tag('row')}"):
        row_number = int(row.attrib["r"])
        if not 27 <= row_number <= 130:
            continue
        cells = {}
        for cell in row.findall(tag("c")):
            column = re.match(r"[A-Z]+", cell.attrib["r"]).group(0)
            cached = cell.find(tag("v"))
            cells[column] = cached.text if cached is not None else None
        serial = value_or_zero(cells, "D")
        if not serial:
            continue
        date = (dt.date(1899, 12, 30) + dt.timedelta(days=serial)).isoformat()
        raw_rows.append({
            "row": row_number,
            "date": date,
            "employeeContribution": value_or_zero(cells, "E"),
            "employerContribution": value_or_zero(cells, "F"),
            "periodReturn": value_or_zero(cells, "H"),
        })

    for item in sorted(raw_rows, key=lambda row: (row["date"], row["row"])):
        cumulative_contributions += item["employeeContribution"] + item["employerContribution"]
        cumulative_return += item["periodReturn"]
        records.append({
            **item,
            "balance": round(cumulative_contributions + cumulative_return, 2),
        })

print(json.dumps({
    "source": "RETIREMENT!27:130",
    "records": records,
    "totals": {
        "employeeContribution": round(sum(item["employeeContribution"] for item in records), 2),
        "employerContribution": round(sum(item["employerContribution"] for item in records), 2),
        "periodReturn": round(sum(item["periodReturn"] for item in records), 2),
        "currentBalance": records[-1]["balance"] if records else 0,
    },
}, separators=(",", ":")))
