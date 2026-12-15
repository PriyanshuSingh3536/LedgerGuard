import { useMemo, useState, type FormEvent } from "react";

import { addDays, toDateInput } from "../lib/format";
import { formatMoney, toMinor } from "../lib/money";
import { useCreateInvoice } from "../lib/queries";
import { Button, Dialog, ErrorNote, Field, Input, useToast } from "./ui";

interface Line {
  key: number;
  description: string;
  quantity: string;
  unitAmount: string;
}

const blankLine = (key: number): Line => ({
  key,
  description: "",
  quantity: "1",
  unitAmount: "",
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function suggestInvoiceNumber() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `INV-${stamp}-${rand}`;
}

export default function NewInvoiceDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title="New invoice"
      description="The invoice is issued as soon as you create it."
    >
      <InvoiceForm onDone={onClose} />
    </Dialog>
  );
}

function InvoiceForm({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const create = useCreateInvoice();

  const [invoiceNumber, setInvoiceNumber] = useState(suggestInvoiceNumber);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [issueDate, setIssueDate] = useState(() => toDateInput(new Date()));
  const [dueDate, setDueDate] = useState(() => toDateInput(addDays(new Date(), 30)));
  const [lines, setLines] = useState<Line[]>([blankLine(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [tax, setTax] = useState("");
  const [discount, setDiscount] = useState("");

  const calc = useMemo(() => {
    const items: Array<{ description: string; quantity: number; unitAmount: number }> = [];
    let incomplete = false;
    let subtotal = 0;

    for (const line of lines) {
      const blank =
        !line.description.trim() && !line.unitAmount.trim() && (line.quantity === "1" || !line.quantity);
      if (blank) continue;

      const quantity = /^\d+$/.test(line.quantity.trim()) ? Number(line.quantity) : NaN;
      const unitAmount = toMinor(line.unitAmount, currency);

      if (
        !line.description.trim() ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        unitAmount === null
      ) {
        incomplete = true;
        continue;
      }
      items.push({ description: line.description.trim(), quantity, unitAmount });
      subtotal += quantity * unitAmount;
    }

    const taxAmount = tax.trim() === "" ? 0 : toMinor(tax, currency);
    const discountAmount = discount.trim() === "" ? 0 : toMinor(discount, currency);
    const total =
      taxAmount !== null && discountAmount !== null ? subtotal + taxAmount - discountAmount : NaN;

    let problem: string | null = null;
    if (!invoiceNumber.trim()) problem = "Enter an invoice number.";
    else if (!customerId.trim()) problem = "Enter a customer ID.";
    else if (!customerName.trim()) problem = "Enter the customer's name.";
    else if (!/^[A-Za-z]{3}$/.test(currency)) problem = "Currency must be a three-letter code.";
    else if (customerEmail.trim() && !EMAIL.test(customerEmail.trim()))
      problem = "Enter a valid customer email, or leave it empty.";
    else if (incomplete)
      problem = "Each line needs a description, a whole-number quantity and a unit amount.";
    else if (items.length === 0) problem = "Add at least one line item.";
    else if (taxAmount === null) problem = "Tax must be a valid amount.";
    else if (discountAmount === null) problem = "Discount must be a valid amount.";
    else if (!Number.isSafeInteger(subtotal)) problem = "Amounts are too large.";
    else if (discountAmount > subtotal) problem = "Discount can't exceed the subtotal.";
    else if (!Number.isFinite(total) || total <= 0) problem = "The invoice total must be above zero.";
    else if (dueDate < issueDate) problem = "Due date can't be before the issue date.";

    return {
      items,
      subtotal,
      taxAmount: taxAmount ?? 0,
      discountAmount: discountAmount ?? 0,
      total,
      problem,
    };
  }, [lines, tax, discount, currency, invoiceNumber, customerId, customerName, customerEmail, issueDate, dueDate]);

  const updateLine = (key: number, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (calc.problem) return;
    try {
      await create.mutateAsync({
        invoiceNumber: invoiceNumber.trim(),
        customerId: customerId.trim(),
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        currency: currency.toUpperCase(),
        lineItems: calc.items,
        taxAmount: calc.taxAmount,
        discountAmount: calc.discountAmount,
        issueDate,
        dueDate,
      });
      toast("success", `Invoice ${invoiceNumber.trim()} created.`);
      onDone();
    } catch {
      /* shown below via create.error */
    }
  };

  const money = (n: number) => formatMoney(n, currency);
  const ready = calc.problem === null;
  const summary = "grid grid-cols-[1fr_auto] gap-x-8 text-sm";

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Invoice number">
          {(p) => (
            <Input {...p} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required />
          )}
        </Field>
        <Field label="Currency">
          {(p) => (
            <Input
              {...p}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))}
              maxLength={3}
              required
            />
          )}
        </Field>
        <Field label="Customer ID" hint="Your own reference for this customer.">
          {(p) => (
            <Input {...p} value={customerId} onChange={(e) => setCustomerId(e.target.value)} required />
          )}
        </Field>
        <Field label="Customer name">
          {(p) => (
            <Input {...p} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required maxLength={200} />
          )}
        </Field>
        <Field label="Customer email" hint="Optional.">
          {(p) => (
            <Input {...p} type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Issue date">
            {(p) => <Input {...p} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />}
          </Field>
          <Field label="Due date">
            {(p) => <Input {...p} type="date" value={dueDate} min={issueDate} onChange={(e) => setDueDate(e.target.value)} required />}
          </Field>
        </div>
      </div>

      <div role="group" aria-label="Line items">
        <div className="grid grid-cols-[1fr_4rem_7rem_2rem] gap-x-2 border-b border-rule-strong pb-1 text-sm font-semibold sm:grid-cols-[1fr_5rem_9rem_2rem]">
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit amount</span>
          <span />
        </div>
        {lines.map((line, i) => {
          const qty = /^\d+$/.test(line.quantity.trim()) ? Number(line.quantity) : NaN;
          const unit = toMinor(line.unitAmount, currency);
          const lineTotal = Number.isFinite(qty) && unit !== null ? qty * unit : null;
          return (
            <div key={line.key} className="border-b border-rule py-1.5">
              <div className="grid grid-cols-[1fr_4rem_7rem_2rem] items-center gap-x-2 sm:grid-cols-[1fr_5rem_9rem_2rem]">
                <Input
                  aria-label={`Line ${i + 1} description`}
                  value={line.description}
                  onChange={(e) => updateLine(line.key, { description: e.target.value })}
                  className="h-9"
                  maxLength={500}
                />
                <Input
                  aria-label={`Line ${i + 1} quantity`}
                  inputMode="numeric"
                  value={line.quantity}
                  onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                  className="num h-9 text-right"
                />
                <Input
                  aria-label={`Line ${i + 1} unit amount`}
                  inputMode="decimal"
                  value={line.unitAmount}
                  onChange={(e) => updateLine(line.key, { unitAmount: e.target.value })}
                  className="num h-9 text-right"
                  placeholder="0.00"
                />
                <button
                  type="button"
                  aria-label={`Remove line ${i + 1}`}
                  disabled={lines.length <= 1}
                  onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  className="rounded-sm text-lg leading-none text-ink-soft hover:bg-madder-wash hover:text-madder disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  ×
                </button>
              </div>
              {lineTotal !== null && lineTotal > 0 && (
                <p className="num mt-0.5 pr-10 text-right text-xs text-ink-soft">
                  Line total {money(lineTotal)}
                </p>
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="quiet"
          className="mt-1"
          onClick={() => {
            setLines((prev) => [...prev, blankLine(nextKey)]);
            setNextKey((k) => k + 1);
          }}
        >
          Add line item
        </Button>
      </div>

      <div className="grid gap-6 sm:grid-cols-[1fr_16rem]">
        <div className="grid grid-cols-2 gap-3 self-start">
          <Field label="Discount" hint="Subtracted from the total.">
            {(p) => (
              <Input {...p} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="num text-right" placeholder="0.00" />
            )}
          </Field>
          <Field label="Tax" hint="Added to the total.">
            {(p) => (
              <Input {...p} inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} className="num text-right" placeholder="0.00" />
            )}
          </Field>
        </div>

        <dl aria-live="polite" className="flex flex-col gap-1">
          <div className={summary}>
            <dt className="text-ink-soft">Subtotal</dt>
            <dd className="num text-right">{money(calc.subtotal)}</dd>
          </div>
          <div className={summary}>
            <dt className="text-ink-soft">Discount</dt>
            <dd className="num text-right">− {money(calc.discountAmount)}</dd>
          </div>
          <div className={summary}>
            <dt className="text-ink-soft">Tax</dt>
            <dd className="num text-right">+ {money(calc.taxAmount)}</dd>
          </div>
          <div className={`${summary} mt-1 border-t border-rule-strong pt-2 font-semibold`}>
            <dt>Total</dt>
            <dd className="num double-rule text-right text-base">
              {Number.isFinite(calc.total) ? money(calc.total) : "–"}
            </dd>
          </div>
        </dl>
      </div>

      {!ready && calc.subtotal + calc.taxAmount + calc.discountAmount > 0 && (
        <p className="text-sm text-madder">{calc.problem}</p>
      )}
      <ErrorNote error={create.error} />

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending} disabled={!ready}>
          Create invoice
        </Button>
      </div>
    </form>
  );
}
