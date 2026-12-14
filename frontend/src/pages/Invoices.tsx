import { Fragment, useEffect, useState } from "react";

import NewInvoiceDialog from "../components/NewInvoiceDialog";
import RecordPaymentDialog from "../components/RecordPaymentDialog";
import {
  Button,
  EmptyState,
  ErrorNote,
  INVOICE_STATUSES,
  Input,
  LoadingBlock,
  PageHeader,
  Pagination,
  StatusBadge,
  statusLabel,
} from "../components/ui";
import { useAuth } from "../lib/auth";
import { formatDate } from "../lib/format";
import { formatMoney } from "../lib/money";
import { useInvoices } from "../lib/queries";
import type { Invoice, InvoiceStatus } from "../lib/types";

// Backend rejects payments on these statuses.
const NOT_PAYABLE: InvoiceStatus[] = ["draft", "cancelled", "paid"];

function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const m = (n: number) => formatMoney(n, invoice.currency);
  return (
    <div className="grid gap-6 bg-paper/70 px-4 py-4 sm:grid-cols-[1fr_15rem]">
      <div>
        <table className="w-full text-sm">
          <caption className="sr-only">Line items for {invoice.invoiceNumber}</caption>
          <thead>
            <tr className="border-b border-rule-strong text-left text-xs text-ink-soft">
              <th className="py-1 font-semibold">Description</th>
              <th className="py-1 text-right font-semibold">Qty</th>
              <th className="py-1 text-right font-semibold">Unit</th>
              <th className="py-1 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lineItems.map((item, i) => (
              <tr key={i} className="border-b border-rule/70">
                <td className="py-1.5 pr-3">{item.description}</td>
                <td className="num py-1.5 text-right">{item.quantity}</td>
                <td className="num py-1.5 text-right">{m(item.unitAmount)}</td>
                <td className="num py-1.5 text-right">{m(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {invoice.customerEmail && (
          <p className="mt-3 text-xs text-ink-soft">Customer email: {invoice.customerEmail}</p>
        )}
        <p className="text-xs text-ink-soft">Customer ID: {invoice.customerId}</p>
      </div>

      <dl className="flex flex-col gap-1 self-start text-sm">
        {(
          [
            ["Subtotal", invoice.subtotal, ""],
            ["Discount", invoice.discountAmount, "− "],
            ["Tax", invoice.taxAmount, "+ "],
          ] as const
        ).map(([label, value, sign]) => (
          <div key={label} className="flex justify-between gap-6">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="num">
              {sign}
              {m(value)}
            </dd>
          </div>
        ))}
        <div className="mt-1 flex justify-between gap-6 border-t border-rule-strong pt-2 font-semibold">
          <dt>Total</dt>
          <dd className="num double-rule">{m(invoice.totalAmount)}</dd>
        </div>
        <div className="flex justify-between gap-6">
          <dt className="text-ink-soft">Paid</dt>
          <dd className="num">{m(invoice.amountPaid)}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function Invoices() {
  const { canWrite } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<InvoiceStatus | "">("");
  const [customerInput, setCustomerInput] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [payFor, setPayFor] = useState<Invoice | null>(null);

  // Wait for a pause in typing before filtering by customer.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setCustomerId(customerInput.trim());
      setPage(1);
    }, 400);
    return () => window.clearTimeout(t);
  }, [customerInput]);

  const { data, error, isLoading, isFetching } = useInvoices({ page, status, customerId });
  const filtered = status !== "" || customerId !== "";

  return (
    <>
      <PageHeader
        title="Invoices"
        intro="Track what customers owe and record the payments that settle it."
        actions={canWrite && <Button onClick={() => setCreating(true)}>New invoice</Button>}
      />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {(["", ...INVOICE_STATUSES] as const).map((s) => (
            <button
              key={s || "all"}
              type="button"
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                status === s
                  ? "border-cloth bg-cloth text-sheet"
                  : "border-rule-strong bg-sheet text-ink-soft hover:bg-cloth-wash"
              }`}
            >
              {s === "" ? "All" : statusLabel(s)}
            </button>
          ))}
        </div>
        <div className="w-full sm:w-56">
          <label htmlFor="customer-filter" className="sr-only">
            Filter by customer ID
          </label>
          <Input
            id="customer-filter"
            placeholder="Filter by customer ID"
            value={customerInput}
            onChange={(e) => setCustomerInput(e.target.value)}
          />
        </div>
      </div>

      {isLoading && <LoadingBlock label="Loading invoices" />}
      <ErrorNote error={error} />

      {data && data.invoices.length === 0 && (
        <EmptyState title={filtered ? "No invoices match these filters" : "No invoices yet"}>
          {filtered
            ? "Try another status or clear the customer filter."
            : canWrite
              ? "Create your first invoice to start tracking payments."
              : "Invoices created by your team will appear here."}
        </EmptyState>
      )}

      {data && data.invoices.length > 0 && (
        <div className={isFetching ? "opacity-70 transition-opacity" : ""}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b border-rule-strong text-left text-xs text-ink-soft">
                  <th className="py-2 pr-3 font-semibold">Invoice</th>
                  <th className="py-2 pr-3 font-semibold">Due</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 text-right font-semibold">Total</th>
                  <th className="py-2 pr-3 text-right font-semibold">Balance due</th>
                  <th className="py-2 font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.map((inv) => {
                  const open = expanded === inv._id;
                  const payable = canWrite && !NOT_PAYABLE.includes(inv.status);
                  return (
                    <Fragment key={inv._id}>
                      <tr className="border-b border-rule align-middle">
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setExpanded(open ? null : inv._id)}
                            className="text-left"
                          >
                            <span className="block font-semibold underline decoration-rule-strong decoration-dotted underline-offset-4">
                              {inv.invoiceNumber}
                            </span>
                            <span className="block text-ink-soft">{inv.customerName}</span>
                          </button>
                        </td>
                        <td className="num py-3 pr-3">{formatDate(inv.dueDate)}</td>
                        <td className="py-3 pr-3">
                          <StatusBadge status={inv.status} />
                        </td>
                        <td className="num py-3 pr-3 text-right">
                          {formatMoney(inv.totalAmount, inv.currency)}
                        </td>
                        <td className="num py-3 pr-3 text-right font-semibold">
                          {formatMoney(inv.balanceDue, inv.currency)}
                        </td>
                        <td className="py-3 text-right">
                          {payable && (
                            <Button variant="quiet" onClick={() => setPayFor(inv)}>
                              Record payment
                            </Button>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr className="border-b border-rule">
                          <td colSpan={6} className="p-0">
                            <InvoiceDetail invoice={inv} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            noun="invoice"
            onChange={setPage}
          />
        </div>
      )}

      <NewInvoiceDialog open={creating} onClose={() => setCreating(false)} />
      <RecordPaymentDialog invoice={payFor} onClose={() => setPayFor(null)} />
    </>
  );
}
