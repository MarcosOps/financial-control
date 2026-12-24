#!/usr/bin/env python3
"""Extract TFSA/RRSP deposits and withdrawals from a Wealthsimple activities CSV."""
import csv
import json
import sys
from decimal import Decimal, ROUND_HALF_UP


def cents(value):
    return int((Decimal(value) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def main(path):
    contributions = []
    with open(path, newline="", encoding="utf-8-sig") as source:
        for index, row in enumerate(csv.DictReader(source), start=2):
            if row.get("account_type") not in {"TFSA", "RRSP"}:
                continue
            if row.get("activity_type") != "MoneyMovement" or row.get("activity_sub_type") != "EFT":
                continue
            amount = cents(row.get("net_cash_amount") or "0")
            if not amount:
                continue
            account = row["account_type"]
            contributions.append({
                "date": row["effective_date"],
                "account": account,
                "direction": "contribution" if amount > 0 else "withdrawal",
                "amountCents": abs(amount),
                "externalKey": ":".join(["wealthsimple", row.get("account_id") or account, row["effective_date"], row.get("effective_time") or "", row.get("activity_sub_type") or "", str(amount), str(index)]),
            })
    json.dump({"source": "wealthsimple", "contributions": contributions}, sys.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: extract-ws-registered-contributions.py /path/to/activities.csv")
    main(sys.argv[1])
