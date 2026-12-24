#!/usr/bin/env python3
"""Extract positive Wealthsimple cash dividends into a portable JSON payload."""
import csv
import hashlib
import json
import sys
from decimal import Decimal, ROUND_HALF_UP


ACCOUNT_CODES = {
    "TFSA": "TFSA",
    "RRSP": "RRSP_WEALTHSIMPLE",
    "Non-registered": "NON_REGISTERED",
}


def cents(value):
    return int((Decimal(value) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def main(path, account_filter=None):
    dividends = []
    with open(path, newline="", encoding="utf-8-sig") as source:
        for row in csv.DictReader(source):
            account = ACCOUNT_CODES.get((row.get("account_type") or "").strip())
            if not account or account_filter and account != account_filter or row.get("activity_type") != "Dividend":
                continue
            symbol = (row.get("symbol") or "").strip().upper()
            amount_cents = cents(row.get("net_cash_amount") or "0")
            if not symbol or amount_cents <= 0:
                continue
            stable_fields = [
                row.get("effective_date") or "",
                row.get("effective_time") or "",
                row.get("account_id") or "",
                row.get("activity_type") or "",
                symbol,
                str(amount_cents),
                row.get("description") or "",
            ]
            digest = hashlib.sha256("\x1f".join(stable_fields).encode("utf-8")).hexdigest()
            dividends.append({
                "date": row["effective_date"],
                "account": account,
                "symbol": symbol,
                "securityName": (row.get("name") or "").strip() or None,
                "amountCents": amount_cents,
                "externalKey": f"wealthsimple-dividend:{digest}",
            })
    json.dump({"source": "wealthsimple", "dividends": dividends}, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) not in (2, 4) or len(sys.argv) == 4 and sys.argv[2] != "--account":
        raise SystemExit("Usage: extract-ws-dividends.py /path/to/activities.csv [--account TFSA|RRSP|Non-registered]")
    requested_account = sys.argv[3] if len(sys.argv) == 4 else None
    if requested_account and requested_account not in ACCOUNT_CODES:
        raise SystemExit("Unsupported Wealthsimple account filter.")
    main(sys.argv[1], ACCOUNT_CODES.get(requested_account))
