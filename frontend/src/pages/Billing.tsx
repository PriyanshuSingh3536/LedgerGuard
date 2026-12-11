import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createInvoice, listInvoices, payInvoice } from '../api/billing';
import { TransactionError, type SimulateMode } from '../api/ledger';
import { isMock } from '../api/mockSession';
import { useNotifications } from '../context/NotificationContext';
import type { Invoice, InvoiceStatus } from '../types/billing';
import { formatDateTime } from '../utils/format';
import { formatMoney, toMinorUnits } from '../utils/money';

const badge: Record<InvoiceStatus, string> = {
  open: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
  overdue: 'bg-red-100 text-red-700',
  void: 'bg-slate-200 text-slate-600',
};

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200';

const newEventId = () => `EVT-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

export default function Billing() {
  const { notify } = useNotifications();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<Set<string>>(new Set());
  const [simulate, setSimulate] = useState<SimulateMode>('none');
  const [showForm, setShowForm] = useState(false);

  // Retry par wahi eventId, taaki double payment na ho
  const eventIds = useRef<Record<string, string>>({});
  const inFlight = useRef(false);

  const reload = useCallback(async () => {
    setError('');
    try {
      setInvoices(await listInvoices());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const pay = async (invoice: Invoice) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusyId(invoice.invoiceId);

    const eventId = (eventIds.current[invoice.invoiceId] ??= newEventId());
    try {
      const result = await payInvoice(invoice.invoiceId, eventId, simulate);
      delete eventIds.current[invoice.invoiceId];
      setUnconfirmed((s) => { const n = new Set(s); n.delete(invoice.invoiceId); return n; });
      notify(
        result.outcome === 'already_paid' ? 'info' : 'success',
        result.outcome === 'already_paid'
          ? `Invoice ${invoice.invoiceId} was already paid. No second charge was made.`
          : `Invoice ${invoice.invoiceId} paid successfully.`
      );
    } catch (e) {
      const kind = e instanceof TransactionError ? e.kind : 'rolled_back';
      if (kind === 'unknown') {
        setUnconfirmed((s) => new Set(s).add(invoice.invoiceId));
        notify('warning', `No confirmation for ${invoice.invoiceId} (${(e as Error).message}) Retrying is safe: the same payment ID is reused, so you cannot be charged twice.`);
      } else {
        delete eventIds.current[invoice.invoiceId];
        notify('error', `Payment failed and was rolled back. Nothing was charged. (${(e as Error).message})`);
      }
    } finally {
      inFlight.current = false;
      setBusyId(null);
      void reload(); // asli state dikhao (timeout_saved mein invoice paid dikhega)
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Billing</h2>
        {isMock() && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            {showForm ? 'Close' : '+ New invoice'}
          </button>
        )}
      </div>

      {showForm && (
        <NewInvoiceForm
          onCreated={() => { setShowForm(false); void reload(); notify('success', 'Invoice created.'); }}
        />
      )}

      {isMock() && (
        <label className="mb-3 flex items-center gap-2 text-xs text-slate-500">
          Demo:
          <select
            value={simulate}
            onChange={(e) => setSimulate(e.target.value as SimulateMode)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="none">Normal</option>
            <option value="rollback">Payment fails (rolled back)</option>
            <option value="timeout">Timeout, not charged</option>
            <option value="timeout_saved">Timeout, but charged (response lost)</option>
          </select>
        </label>
      )}

      {loading && <p className="text-slate-500">Loading...</p>}
      {error && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{error}</p>}

      {!loading && !error && (
        invoices.length === 0 ? (
          <p className="rounded-xl bg-white p-6 text-slate-500 shadow-sm">No invoices yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Invoice</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => {
                  const payable = i.status === 'open' || i.status === 'overdue';
                  const retry = unconfirmed.has(i.invoiceId);
                  return (
                    <tr key={i.invoiceId} className="border-b border-slate-100">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs">{i.invoiceId}</div>
                        {i.description && <div className="text-xs text-slate-500">{i.description}</div>}
                      </td>
                      <td className="px-4 py-3">{i.customer}</td>
                      <td className="px-4 py-3 text-right font-medium">{formatMoney(i.amount, i.currency)}</td>
                      <td className="px-4 py-3 text-slate-500">{i.dueDate ? formatDateTime(i.dueDate) : '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${badge[i.status]}`}>
                          {i.status}
                        </span>
                        {retry && payable && (
                          <div className="mt-1 text-xs text-orange-700">Payment unconfirmed</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {payable && (
                          <button
                            onClick={() => pay(i)}
                            disabled={busyId !== null}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busyId === i.invoiceId ? 'Processing...' : retry ? 'Retry payment' : 'Pay'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

function NewInvoiceForm({ onCreated }: { onCreated: () => void }) {
  const [customer, setCustomer] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const minor = toMinorUnits(amount);
    if (!customer.trim()) return setError('Enter the customer name.');
    if (minor === null) return setError('Enter a valid amount, for example 4999.00.');
    setSaving(true);
    setError('');
    try {
      await createInvoice({ customer: customer.trim(), description: description.trim() || undefined, currency, amount: minor });
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mb-4 space-y-3 rounded-xl bg-white p-5 shadow-sm">
      <h3 className="font-medium">New invoice</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <input placeholder="Customer" value={customer} onChange={(e) => setCustomer(e.target.value)} className={inputClass} />
        <input placeholder="Description (optional)" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        <input inputMode="decimal" placeholder="Amount (e.g. 4999.00)" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
          {['INR', 'USD', 'EUR'].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <button disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
        {saving ? 'Saving...' : 'Create invoice'}
      </button>
    </form>
  );
}