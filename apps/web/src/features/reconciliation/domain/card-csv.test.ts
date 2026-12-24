import { describe, expect, it } from "vitest";
import { parseCardCsv } from "./card-csv";

describe("parseCardCsv", () => {
  it("reads the current card CSV columns and preserves signed amounts", () => {
    const rows = parseCardCsv(`transaction_date,post_date,type,details,amount,currency\n2026-05-09,2026-05-10,Purchase,"STORE, INC.",10.44,CAD\n2026-05-11,2026-05-11,Refund,Store,-2.91,CAD`);
    expect(rows).toEqual([
      { lineNumber: 2, transactionDate: "2026-05-09", postDate: "2026-05-10", type: "Purchase", details: "STORE, INC.", amountCents: 1044, currency: "CAD" },
      { lineNumber: 3, transactionDate: "2026-05-11", postDate: "2026-05-11", type: "Refund", details: "Store", amountCents: -291, currency: "CAD" },
    ]);
  });

  it("requires the amount column", () => {
    expect(() => parseCardCsv("date,details\n2026-05-09,Store")).toThrow("amount column");
  });
});
