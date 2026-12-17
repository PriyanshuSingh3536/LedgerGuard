import { useMemo, useState, type FormEvent } from "react";

import { isUnconfirmed, useSubmitTransaction } from "../lib/attempts";
import { newId } from "../lib/format";
import { formatMoney, toMinor } from "../lib/money";
import type { EntrySide } from "../lib/types";
import { Button, Dialog, ErrorNote, Field, Input, useToast } from "./ui";

interface Row {
  key: number;
  accountId: string;
  debit: string;
  credit: string;
}

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "JPY"];

const blankRow = (key: number): Row => ({ key, accountId: "", debit: "", credit: "" });

export default function NewTransactionDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  // Re-mounting the inner form on every open gives it fresh IDs and a clean slate.
  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title="New transaction"
      description="Enter each line in the Debit or Credit column. The two columns must match before you can record it."
    >
      <TransactionForm onDone={onClose} />
    </Dialog>
  );
}

function TransactionForm({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const create = useSubmitTransaction();

  // Generated once per open. If a submit fails mid-flight and you retry, the same
  // eventId is sent, so the server can never record the transaction twice.
  const [eventId, setEventId] = useState(() => newId("evt"));
  const [transactionId, setTransactionId] = useState(() => newId("txn"));
  const [currency, setCurrency] = useState("INR");
  const [description, setDescription] = useState("");
  const [rows, setRows] = useState<Row[]>([blankRow(1), blankRow(2)]);
  const [nextKey, setNextKey] = useState(3);

  const analysis = useMemo(() => {
    const lines: Array<{ accountId: string; side: EntrySide; amount: number }> = [];
    let incomplete = false;
    let debitTotal = 0;
    let creditTotal = 0;

    for (const row of rows) {
      const hasAccount = row.accountId.trim() !== "";
      const hasDebit = row.debit.trim() !== "";
      const hasCredit = row.credit.trim() !== "";
      if (!hasAccount && !hasDebit && !hasCredit) continue; // untouched row

      const side: EntrySide = hasDebit ? "debit" : "credit";
      const amount = toMinor(hasDebit ? row.debit : row.credit, currency);

      if (!hasAccount || (!hasDebit && !hasCredit) || amount === null || amount <= 0) {
        incomplete = true;
        continue;
      }
      lines.push({ accountId: row.accountId.trim(), side, amount });
      if (side === "debit") debitTotal += amount;
      else creditTotal += amount;
    }

    const hasBoth =
      lines.some((l) => l.side === "debit") && lines.some((l) => l.side === "credit");
    const safe = Number.isSafeInteger(debitTotal) && Number.isSafeInteger(creditTotal);
    const diff = debitTotal - creditTotal;

    let problem: string | null = null;
    if (!/^[A-Za-z]{3}$/.test(currency)) problem = "Currency must be a three-letter code.";
    else if (incomplete)
      problem = "Each line needs an account and an amount in either Debit or Credit.";
    else if (lines.length < 2) problem = "Add at least two lines.";
    else if (!hasBoth) problem = "A transaction needs at least one debit and one credit.";
    else if (!safe) problem = "Totals are too large.";
    else if (diff !== 0)
      problem = `Out of balance by ${formatMoney(Math.abs(diff), currency)}. Debits and credits must match.`;
    else if (!eventId.trim() || !transactionId.trim())
      problem = "Event ID and transaction ID are required.";

    return { lines, debitTotal, creditTotal, problem };
  }, [rows, currency, eventId, transactionId]);

  const updateRow = (key: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (analysis.problem) return;
    try {
      const result = await create.submit({
        eventId: eventId.trim(),
        transactionId: transactionId.trim(),
        currency: currency.toUpperCase(),
        description: description.trim() || undefined,
        entries: analysis.lines,
      });
      if (result.duplicate) {
        toast("info", "This event was already recorded earlier. Nothing was changed.");
      } else {
        toast("success", "Transaction recorded.");
      }
      onDone();
    } catch {
      /* surfaced below through create.error */
    }
  };

  const balanced = analysis.problem === null;
  const hasAmounts = analysis.debitTotal > 0 || analysis.creditTotal > 0;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <Field label="Description" hint="Optional. Shown in the ledger.">
          {(p) => (
            <Input
              {...p}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              placeholder="Office rent for December"
            />
          )}
        </Field>
        <Field label="Currency">
          {(p) => (
            <>
              <Input
                {...p}
                list="currency-options"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))}
                maxLength={3}
                required
                autoCapitalize="characters"
              />
              <datalist id="currency-options">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      </div>

      {/* The lines, laid out as real Debit / Credit columns */}
      <div role="group" aria-label="Ledger lines">
        <div className="grid grid-cols-[1fr_7.5rem_7.5rem_2rem] gap-x-2 border-b border-rule-strong pb-1 text-sm font-semibold sm:grid-cols-[1fr_9rem_9rem_2rem]">
          <span>Account</span>
          <span className="text-right">Debit</span>
          <span className="text-right">Credit</span>
          <span />
        </div>

        {rows.map((row, i) => (
          <div
            key={row.key}
            className="grid grid-cols-[1fr_7.5rem_7.5rem_2rem] items-center gap-x-2 border-b border-rule py-1.5 sm:grid-cols-[1fr_9rem_9rem_2rem]"
          >
            <Input
              aria-label={`Line ${i + 1} account`}
              value={row.accountId}
              onChange={(e) => updateRow(row.key, { accountId: e.target.value })}
              placeholder={i === 0 ? "cash" : "revenue"}
              className="h-9"
            />
            <Input
              aria-label={`Line ${i + 1} debit amount`}
              inputMode="decimal"
              value={row.debit}
              onChange={(e) => updateRow(row.key, { debit: e.target.value, credit: "" })}
              className="num h-9 text-right"
              placeholder="0.00"
            />
            <Input
              aria-label={`Line ${i + 1} credit amount`}
              inputMode="decimal"
              value={row.credit}
              onChange={(e) => updateRow(row.key, { credit: e.target.value, debit: "" })}
              className="num h-9 text-right"
              placeholder="0.00"
            />
            <button
              type="button"
              aria-label={`Remove line ${i + 1}`}
              disabled={rows.length <= 2}
              onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
              className="rounded-sm text-lg leading-none text-ink-soft hover:bg-madder-wash hover:text-madder disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ×
            </button>
          </div>
        ))}

        {/* Totals, underlined twice */}
        <div
          aria-live="polite"
          className="grid grid-cols-[1fr_7.5rem_7.5rem_2rem] items-center gap-x-2 py-2 sm:grid-cols-[1fr_9rem_9rem_2rem]"
        >
          <span className="text-sm font-semibold">Total</span>
          <span className="num double-rule px-3 text-right text-base font-semibold">
            {hasAmounts ? formatMoney(analysis.debitTotal, currency) : "–"}
          </span>
          <span className="num double-rule px-3 text-right text-base font-semibold">
            {hasAmounts ? formatMoney(analysis.creditTotal, currency) : "–"}
          </span>
          <span />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              setRows((prev) => [...prev, blankRow(nextKey)]);
              setNextKey((k) => k + 1);
            }}
          >
            Add line
          </Button>
          <p
            className={`text-sm font-medium ${
              balanced ? "text-cloth" : hasAmounts ? "text-madder" : "text-ink-soft"
            }`}
          >
            {balanced ? "Balanced. Ready to record." : (analysis.problem ?? "")}
          </p>
        </div>
      </div>

      <details className="rounded-sm border border-rule bg-paper/60 px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">Reference IDs</summary>
        <p className="mt-2 text-ink-soft">
          Generated for you. The event ID makes retries safe: sending the same event twice
          never records it twice.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Event ID">
            {(p) => (
              <Input {...p} value={eventId} onChange={(e) => setEventId(e.target.value)} />
            )}
          </Field>
          <Field label="Transaction ID">
            {(p) => (
              <Input
                {...p}
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Button
          type="button"
          variant="quiet"
          className="mt-2"
          onClick={() => {
            setEventId(newId("evt"));
            setTransactionId(newId("txn"));
          }}
        >
          Generate new IDs
        </Button>
      </details>

      <ErrorNote error={create.error} />
      {create.error && isUnconfirmed(create.error) && (
        <p className="rounded-sm bg-amber-wash px-3 py-2 text-sm text-amber-ink">
          We could not confirm if this was saved. Submit again without changes, or use "Retry
          safely" on the Ledger page. The same event ID is never recorded twice.
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending} disabled={!balanced}>
          Record transaction
        </Button>
      </div>
    </form>
  );
}
