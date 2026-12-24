"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, LoaderCircle, Trash2 } from "lucide-react";
import type { AccountTransfer, FormsSnapshot, InvestmentCashRealizationKind, InvestmentCashTransferAccount, InvestmentTradeBalance } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { SectionCard } from "@/components/ui/section-card";
import { cashTransferGateway, investmentCashTransferGateway } from "@/features/transfers/services/http-cash-transfer-gateway";
import { registeredSavingsGateway } from "@/features/transfers/services/http-registered-savings-gateway";
import { formatCurrency, moneyTone } from "@/lib/currency";

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function CashTransferPage() {
  const [snapshot, setSnapshot] = useState<FormsSnapshot | null>(null);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);
  const [investmentBalances, setInvestmentBalances] = useState<InvestmentTradeBalance[]>([]);
  const [from, setFrom] = useState("Cash");
  const [to, setTo] = useState("Wealthsimple");
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(0);
  const [investmentDirection, setInvestmentDirection] = useState<"contribution" | "withdrawal">("contribution");
  const [investmentAccount, setInvestmentAccount] = useState<InvestmentCashTransferAccount>("TFSA");
  const [investmentRealizationKind, setInvestmentRealizationKind] = useState<InvestmentCashRealizationKind>("DIVIDEND");
  const [investmentAmount, setInvestmentAmount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void Promise.all([cashTransferGateway.snapshot(), cashTransferGateway.history(), investmentCashTransferGateway.tradeBalances()])
      .then(([loadedSnapshot, loadedTransfers, loadedInvestmentBalances]) => { setSnapshot(loadedSnapshot); setTransfers(loadedTransfers); setInvestmentBalances(loadedInvestmentBalances); })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load transfers."));
  }, []);
  const sourceBalance = useMemo(() => snapshot?.cashBalances.find((balance) => balance.name === from)?.calculated ?? 0, [snapshot, from]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || from === to || !Number.isFinite(amount) || amount <= 0) {
      setError("Choose different accounts and enter a positive amount.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await cashTransferGateway.create({ from, to, date, amount });
      setSnapshot(updated);
      const [updatedTransfers, updatedInvestmentBalances] = await Promise.all([cashTransferGateway.history(), investmentCashTransferGateway.tradeBalances()]);
      setTransfers(updatedTransfers);
      setInvestmentBalances(updatedInvestmentBalances);
      setAmount(0);
      setMessage(`${formatCurrency(amount)} moved from ${from} to ${to}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not move funds.");
    } finally {
      setBusy(false);
    }
  }

  async function voidTransfer(transfer: AccountTransfer) {
    if (!window.confirm(`Cancel transfer of ${formatCurrency(transfer.amount)} from ${transfer.from} to ${transfer.to}? It will remain in audit history.`)) return;
    setBusy(true);
    setError("");
    try {
      const updated = await cashTransferGateway.voidManual(transfer.id);
      setSnapshot(updated);
      const [updatedTransfers, updatedInvestmentBalances] = await Promise.all([cashTransferGateway.history(), investmentCashTransferGateway.tradeBalances()]);
      setTransfers(updatedTransfers);
      setInvestmentBalances(updatedInvestmentBalances);
      setMessage("Transfer cancelled. Calculated balances were restored.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel transfer.");
    } finally {
      setBusy(false);
    }
  }

  async function submitInvestmentMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || !Number.isFinite(investmentAmount) || investmentAmount <= 0) {
      setError("Enter a date and positive amount.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const isRegisteredAccount = investmentAccount === "TFSA" || investmentAccount === "RRSP_WEALTHSIMPLE";
      if (investmentDirection === "contribution" && !isRegisteredAccount) throw new Error("Contributions are available for TFSA and RRSP (Wealthsimple). ");
      const updated = isRegisteredAccount
        ? await registeredSavingsGateway.create({
          date,
          account: investmentAccount === "TFSA" ? "TFSA" : "RRSP",
          direction: investmentDirection,
          amount: investmentAmount,
          realizationKind: investmentDirection === "withdrawal" ? investmentRealizationKind : undefined,
        })
        : await investmentCashTransferGateway.create({ account: investmentAccount, date, amount: investmentAmount, realizationKind: investmentRealizationKind });
      setSnapshot(updated);
      const [updatedTransfers, updatedInvestmentBalances] = await Promise.all([cashTransferGateway.history(), investmentCashTransferGateway.tradeBalances()]);
      setTransfers(updatedTransfers);
      setInvestmentBalances(updatedInvestmentBalances);
      setInvestmentAmount(0);
      setMessage(investmentDirection === "contribution"
        ? `${formatCurrency(investmentAmount)} contributed to ${investmentAccount === "TFSA" ? "TFSA" : "RRSP (Wealthsimple)"}.`
        : `${formatCurrency(investmentAmount)} moved from ${investmentAccount.replaceAll("_", " ")} to Wealthsimple.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record investment movement.");
    } finally {
      setBusy(false);
    }
  }

  return <AppShell title="Transfers" description="Move money between your cash accounts without creating income or expenses.">
    <div className="space-y-6">
      <SectionCard eyebrow="Cash movement" title="Move available money">
        <p className="-mt-3 mb-5 text-sm leading-6 text-slate-400">Income starts in Wealthsimple. Use this screen to move available money between Wealthsimple, Cash, RBC and Simple. Transfers do not affect income, expenses or reports.</p>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submit}>
          <label><span className="label">From</span><SearchableListInput options={(snapshot?.cashBalances ?? []).map((balance) => ({ value: balance.name, label: balance.name }))} value={from} onValueChange={setFrom} ariaLabel="Transfer source account" placeholder="Choose source account" required /></label>
          <label><span className="label">To</span><SearchableListInput options={(snapshot?.cashBalances ?? []).map((balance) => ({ value: balance.name, label: balance.name }))} value={to} onValueChange={setTo} ariaLabel="Transfer destination account" placeholder="Choose destination account" required /></label>
          <label><span className="label">Date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label><span className="label">Amount (CAD)</span><CurrencyInput value={amount} onValueChange={setAmount} ariaLabel="Transfer amount in Canadian dollars" /></label>
          <div className="flex items-end xl:col-span-4"><Button type="submit" disabled={busy || !snapshot}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRightLeft size={16} />} Move funds</Button></div>
        </form>
        <p className="mt-4 text-sm text-slate-400">Available calculated balance in <strong className="text-slate-200">{from}</strong>: <strong className={moneyTone(sourceBalance, "text-lime-200")}>{formatCurrency(sourceBalance)}</strong></p>
      </SectionCard>
      <SectionCard eyebrow="Investment movement" title="Add or realize investment money">
        <p className="-mt-3 mb-5 text-sm leading-6 text-slate-400">A contribution moves Wealthsimple cash into TFSA or RRSP. A withdrawal returns realized cash to Wealthsimple after its dividend or sale was recorded. Neither movement is an expense.</p>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-5" onSubmit={submitInvestmentMovement}>
          <label><span className="label">Movement</span><SearchableListInput options={[{ value: "contribution", label: "Contribution from Wealthsimple" }, { value: "withdrawal", label: "Realized cash to Wealthsimple" }]} value={investmentDirection} onValueChange={(value) => { const direction = value as "contribution" | "withdrawal"; setInvestmentDirection(direction); if (direction === "contribution" && !["TFSA", "RRSP_WEALTHSIMPLE"].includes(investmentAccount)) setInvestmentAccount("TFSA"); }} ariaLabel="Investment movement" placeholder="Choose movement" required /></label>
          <label><span className="label">Investment account</span><SearchableListInput options={investmentDirection === "contribution" ? [{ value: "TFSA", label: "TFSA (Wealthsimple)" }, { value: "RRSP_WEALTHSIMPLE", label: "RRSP (Wealthsimple)" }] : [{ value: "NON_REGISTERED", label: "Non-registered" }, { value: "TFSA", label: "TFSA (Wealthsimple)" }, { value: "RRSP_WEALTHSIMPLE", label: "RRSP (Wealthsimple)" }, { value: "CRYPTO", label: "Crypto" }]} value={investmentAccount} onValueChange={(value) => setInvestmentAccount(value as InvestmentCashTransferAccount)} ariaLabel="Investment movement account" placeholder="Choose investment account" required /></label>
          {investmentDirection === "withdrawal" ? <label><span className="label">Realized cash</span><SearchableListInput options={[{ value: "DIVIDEND", label: "Dividend transferred" }, { value: "SALE_PROCEEDS", label: "Stock-sale proceeds" }, { value: "OTHER", label: "Other realized cash" }]} value={investmentRealizationKind} onValueChange={(value) => setInvestmentRealizationKind(value as InvestmentCashRealizationKind)} ariaLabel="Realized cash type" placeholder="Choose cash type" required /></label> : <label><span className="label">Date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} /></label>}
          {investmentDirection === "withdrawal" && <label><span className="label">Date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} /></label>}
          <label><span className="label">Amount (CAD)</span><CurrencyInput value={investmentAmount} onValueChange={setInvestmentAmount} ariaLabel="Investment movement amount in Canadian dollars" /></label>
          <div className="flex items-end xl:col-span-5"><Button type="submit" disabled={busy || !snapshot}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRightLeft size={16} />}{investmentDirection === "contribution" ? "Record contribution" : "Move to Wealthsimple"}</Button></div>
        </form>
      </SectionCard>
      <SectionCard eyebrow="Current balances" title="Cash and investment accounts">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{snapshot?.cashBalances.map((balance) => <div key={balance.name} className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="font-bold text-slate-200">{balance.name}</p><p className="mt-2 text-xs text-slate-500">Calculated</p><strong className={`text-lg ${moneyTone(balance.calculated, "text-lime-200")}`}>{formatCurrency(balance.calculated)}</strong><p className={`mt-2 text-xs ${moneyTone(balance.actual, "text-slate-500")}`}>Actual: {formatCurrency(balance.actual)}</p></div>)}</div>
        <div className="mt-6 border-t border-slate-800 pt-5">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Investment cash available to trade</p>
          <p className="mt-2 text-sm leading-6 text-slate-400">Calculated cash still held inside each investment account. It includes deposits, buys, sales, dividends, fees and transfers; it is not part of Wealthsimple cash until you record a withdrawal.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{investmentBalances.map((balance) => <div key={balance.account} className="rounded-xl border border-violet-300/15 bg-violet-300/5 p-4"><p className="font-bold text-slate-200">{balance.name}</p><p className="mt-2 text-xs text-slate-500">Available to trade</p><strong className={`text-lg ${moneyTone(balance.availableToTrade, "text-violet-200")}`}>{formatCurrency(balance.availableToTrade)}</strong><p className="mt-2 text-xs text-slate-500">Calculated from investment activity</p></div>)}</div>
        </div>
      </SectionCard>
      <SectionCard eyebrow="Account activity" title={`${transfers.length} active transfers`}>
        {!transfers.length ? <p className="py-6 text-sm text-slate-400">No transfers have been recorded yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[46rem] text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Date</th><th className="pb-3">From</th><th className="pb-3">To</th><th className="pb-3">Type</th><th className="pb-3">Detail</th><th className="pb-3 text-right">Amount</th><th className="pb-3 text-right">Action</th></tr></thead><tbody>{transfers.map((transfer) => <tr key={transfer.id} className="border-b border-slate-800/90 last:border-0"><td className="py-3 text-slate-400">{transfer.date}</td><td className="py-3 font-semibold text-slate-200">{transfer.from}</td><td className="py-3 font-semibold text-slate-200">{transfer.to}</td><td className="py-3">{transfer.kind === "manual" ? <span className="text-sky-200">Manual</span> : transfer.kind === "investment_contribution" ? <span className="text-amber-200">Registered savings</span> : transfer.kind === "investment_withdrawal" ? <span className="text-violet-200">Investment withdrawal</span> : <span className="text-lime-200">Reconciliation payment</span>}</td><td className="py-3 text-slate-400">{transfer.detail ?? "—"}</td><td className={`py-3 text-right font-bold ${moneyTone(transfer.amount, "text-slate-200")}`}>{formatCurrency(transfer.amount)}</td><td className="py-2 text-right">{transfer.kind === "reconciliation_payment" ? <span className="text-xs text-slate-500">PG controlled</span> : <Button type="button" tone="danger" className="min-h-8 px-2 py-1" disabled={busy} onClick={() => void voidTransfer(transfer)}><Trash2 size={14} /> Cancel</Button>}</td></tr>)}</tbody></table></div>}
      </SectionCard>
      {message && <p className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
