export type ImportedCardLine = {
  lineNumber: number;
  transactionDate: string | null;
  postDate: string | null;
  type: string | null;
  details: string;
  amountCents: number;
  currency: string | null;
};

function parseRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (character === '"') {
      if (quoted && content[index + 1] === '"') {
        value += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && content[index + 1] === "\n") index += 1;
      row.push(value);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      value = "";
    } else value += character;
  }
  row.push(value);
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  if (quoted) throw new Error("CSV has an unclosed quoted value.");
  return rows;
}

function normalizeHeader(value: string) {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase();
}

function valueAt(row: string[], headers: Map<string, number>, name: string) {
  const index = headers.get(name);
  return index === undefined ? "" : (row[index] ?? "").trim();
}

function parseAmount(value: string) {
  const compact = value.replace(/\s/g, "");
  const comma = compact.lastIndexOf(",");
  const dot = compact.lastIndexOf(".");
  const normalized = comma >= 0 && dot >= 0
    ? (comma > dot ? compact.replace(/\./g, "").replace(",", ".") : compact.replace(/,/g, ""))
    : compact.replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) throw new Error(`Invalid amount: ${value}`);
  return Math.round(amount * 100);
}

function dateOrNull(value: string, name: string) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Invalid ${name}: ${value}`);
  return value;
}

/** Parses the card-export format already used by the spreadsheet reconciler. */
export function parseCardCsv(content: string): ImportedCardLine[] {
  const rows = parseRows(content);
  if (rows.length < 2) throw new Error("CSV has no transaction rows.");
  const headers = new Map(rows[0].map((value, index) => [normalizeHeader(value), index]));
  if (!headers.has("amount")) throw new Error("CSV must contain an amount column.");
  const lines = rows.slice(1).map((row, index) => {
    const rawAmount = valueAt(row, headers, "amount");
    if (!rawAmount) throw new Error(`CSV line ${index + 2} has no amount.`);
    const currency = valueAt(row, headers, "currency").toUpperCase();
    return {
      lineNumber: index + 2,
      transactionDate: dateOrNull(valueAt(row, headers, "transaction_date"), "transaction date"),
      postDate: dateOrNull(valueAt(row, headers, "post_date"), "post date"),
      type: valueAt(row, headers, "type") || null,
      details: valueAt(row, headers, "details"),
      amountCents: parseAmount(rawAmount),
      currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    };
  });
  if (lines.length > 1000) throw new Error("CSV is limited to 1,000 rows per import.");
  return lines;
}
