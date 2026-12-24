import type {
  FormsSnapshot,
  LedgerEntry,
  PaymentSource,
} from "@financial/contracts";

const cardNameBySource: Record<string, string> = {
  RBC: "RBC",
  BMO: "BMO",
  WS_VISA: "WS VISA",
};

function calculatedWealthsimple(snapshot: FormsSnapshot) {
  const wealthsimple = snapshot.cashBalances.find((balance) => balance.name === "Wealthsimple");
  if (!wealthsimple) throw new Error("Wealthsimple balance configuration was not found.");
  return wealthsimple;
}

function calculatedCard(snapshot: FormsSnapshot, source: PaymentSource) {
  const cardName = cardNameBySource[source];
  const card = snapshot.cardBalances.find((balance) =>
    balance.name === cardName
  );
  if (!card) {
    throw new Error(`Card balance configuration was not found for ${source}.`);
  }
  return card;
}

/**
 * Rules confirmed from the current Forms workflow:
 * - Income increases calculated Wealthsimple.
 * - Expense paid with Cash reduces calculated Wealthsimple.
 * - Expense paid with a credit card increases that card's calculated balance.
 */
export function applyEntryToCalculatedBalances(
  snapshot: FormsSnapshot,
  entry: LedgerEntry,
): FormsSnapshot {
  const next = structuredClone(snapshot);

  if (entry.kind === "income") {
    calculatedWealthsimple(next).calculated += entry.amount;
    return next;
  }

  if (entry.source === "CASH") {
    calculatedWealthsimple(next).calculated -= entry.amount;
    return next;
  }

  calculatedCard(next, entry.source ?? "").calculated += entry.amount;
  return next;
}
