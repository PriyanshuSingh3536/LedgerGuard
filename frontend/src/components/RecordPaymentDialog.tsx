import { useState, type FormEvent } from "react";

import { newId } from "../lib/format";
import { formatMoney, toInputValue, toMinor } from "../lib/money";
import { useRecordPayment } from "../lib/queries";
import type { Invoice, PaymentMethod } from "../lib/types";
import { Button, Dialog, ErrorNote, Field, Input, Select, Textarea, useToast } from "./ui";

const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

export default function RecordPaymentDialog({
  invoice,
  onClose,
}: {
  invoice: Invoice | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={invoice !== null}
      onClose={onClose}
      title="Record payment"
      description={invoice ? `${invoice.invoiceNumber} · ${invoice.customerName}` : undefined}
    >
      {invoice && <PaymentForm invoice={invoice} onDone={onClose} />}
    </Dialog>
  );
}

function PaymentForm({ invoice, onDone }: { invoice: Invoice; onDone: () => void }) {
  const toast = useToast();
  const record = useRecordPayment();

  // Fixed for the life of the dialog so a retry can never double-record a payment.
  const [paymentId] = useState(() => newId("pay"));
  const [idempotencyKey] = useState(() => newId("idem"));

  const [amount, setAmount] = useState(() => toInputValue(invoice.balanceDue, invoice.currency));
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [outcome, setOutcome] = useState<"successful" | "failed">("successful");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  const minor = toMinor(amount, invoice.currency);
  let problem: string | null = null;
  if (minor === null || minor <= 0) problem = "Enter a valid payment amount.";
  else if (outcome === "successful" && minor > invoice.balanceDue)
    problem = `A payment can't exceed the balance due (${formatMoney(invoice.balanceDue, invoice.currency)}).`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (problem || minor === null) return;
    try {
      const result = await record.mutateAsync({
        invoiceId: invoice._id,
        paymentId,
        idempotencyKey,
        amount: minor,
        currency: invoice.currency,
        method,
        status: outcome,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      if (result._meta.status === 200) {
        toast("info", "This payment was already recorded. Nothing was changed.");
      } else if (outcome === "failed") {
        toast("info", "Failed payment attempt logged. The balance is unchanged.");
      } else {
        toast("success", `Payment of ${formatMoney(minor, invoice.currency)} recorded.`);
      }
      onDone();
    } catch {
      /* shown below via record.error */
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3 border-y border-rule py-3 text-sm">
        {[
          ["Invoice total", invoice.totalAmount],
          ["Paid so far", invoice.amountPaid],
          ["Balance due", invoice.balanceDue],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt className="text-ink-soft">{label}</dt>
            <dd className="num text-base font-semibold">
              {formatMoney(value as number, invoice.currency)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Amount (${invoice.currency})`}>
          {(p) => (
            <Input
              {...p}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="num text-right"
              required
            />
          )}
        </Field>
        <Field label="Method">
          {(p) => (
            <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Outcome" hint="Log a failed attempt without changing the balance.">
          {(p) => (
            <Select {...p} value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
              <option value="successful">Successful</option>
              <option value="failed">Failed</option>
            </Select>
          )}
        </Field>
        <Field label="Reference" hint="Cheque number, UTR or similar. Optional.">
          {(p) => <Input {...p} value={reference} onChange={(e) => setReference(e.target.value)} />}
        </Field>
      </div>
      <Field label="Notes" hint="Optional.">
        {(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>

      {problem && amount.trim() !== "" && <p className="text-sm text-madder">{problem}</p>}
      <ErrorNote error={record.error} />

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={record.isPending} disabled={problem !== null}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
