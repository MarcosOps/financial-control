/**
 * Invoked by the Kubernetes CronJob. The web API owns all market-value
 * calculations; this small scheduler only decides the Toronto reference date
 * and authenticates its internal request.
 */

const serviceUrl = process.env.SNAPSHOT_SERVICE_URL;
const token = process.env.SNAPSHOT_JOB_TOKEN;
const timeZone = process.env.SNAPSHOT_TIME_ZONE ?? "America/Toronto";

if (!serviceUrl) throw new Error("SNAPSHOT_SERVICE_URL is required.");
if (!token) throw new Error("SNAPSHOT_JOB_TOKEN is required.");

function partsFor(date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return Object.fromEntries(formatter.formatToParts(date)
    .filter((part) => part.type !== "literal")
    .map((part) => [part.type, part.value]));
}

function isoDate(parts) {
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function monthEnd(year, month) {
  const day = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  return `${year}-${month}-${String(day).padStart(2, "0")}`;
}

function previousMonthEnd(parts) {
  const year = Number(parts.year);
  const month = Number(parts.month);
  const previousYear = month === 1 ? year - 1 : year;
  const previousMonth = month === 1 ? 12 : month - 1;
  return monthEnd(String(previousYear), String(previousMonth).padStart(2, "0"));
}

const now = new Date();
const today = partsFor(now);
const referenceDate = isoDate(today);
const day = Number(today.day);
const isLastDay = referenceDate === monthEnd(today.year, today.month);

let mode;
let snapshotDate;
if (isLastDay) {
  mode = "close";
  snapshotDate = referenceDate;
} else if (day <= 3) {
  mode = "recover";
  snapshotDate = previousMonthEnd(today);
} else {
  process.stdout.write(`No month-end action required on ${referenceDate} (${timeZone}).\n`);
  process.exit(0);
}

const endpoint = new URL("/api/investments/month-end-snapshot", serviceUrl);
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-financial-control-snapshot-token": token,
  },
  body: JSON.stringify({ mode, snapshotDate }),
});
const body = await response.text();
if (!response.ok) throw new Error(`Snapshot API returned ${response.status}: ${body}`);
process.stdout.write(`Investment snapshot ${mode} completed for ${snapshotDate}: ${body}\n`);
