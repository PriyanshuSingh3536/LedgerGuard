import { endpoints } from './endpoints';
import { TransactionError, type SimulateMode } from './ledger';
import { getMockOrg, isMock } from './mockSession';
import type { Invoice, NewInvoiceInput, PayResult } from '../types/billing';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const short = () => crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();

function seed(org: string): Invoice[] {
  if (org === 'company-b') {
    return [
      { invoiceId: 'INV-B001', customer: 'Northwind Traders', description: 'Annual licence', currency: 'INR',
        amount: 1200000, status: 'open', dueDate: '2026-12-31T00:00:00.000Z', createdAt: '2026-11-15T11:00:00.000Z' },
    ];
  }
  return [
    { invoiceId: 'INV-1001', customer: 'Acme Corp', description: 'Pro plan - December', currency: 'INR',
      amount: 499900, status: 'open', dueDate: '2026-12-20T00:00:00.000Z', createdAt: '2026-12-01T09:00:00.000Z' },
    { invoiceId: 'INV-1002', customer: 'Globex', description: 'API usage - November', currency: 'INR',
      amount: 125050, status: 'overdue', dueDate: '2026-12-01T00:00:00.000Z', createdAt: '2026-11-18T14:10:00.000Z' },
    { invoiceId: 'INV-1000', customer: 'Initech', description: 'Support add-on', currency: 'USD',
      amount: 2500, status: 'paid', createdAt: '2026-11-10T08:00:00.000Z', paidAt: '2026-11-11T10:00:00.000Z',
      paymentEventId: 'EVT-SEED0001' },
  ];
}

const stores: Record<string, Invoice[]> = {};
function store(): Invoice[] {
  const org = getMockOrg();
  if (!stores[org]) stores[org] = seed(org);
  return stores[org];
}

function requireBilling(): string {
  if (!endpoints.billing.invoices) {
    throw new Error('The billing API is not connected yet. Add its endpoints in api/endpoints.ts.');
  }
  return endpoints.billing.invoices;
}

export async function listInvoices(): Promise<Invoice[]> {
  if (isMock()) {
    await wait(300);
    return [...store()].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }
  requireBilling();
  // TODO: backend ka response shape milne par yahan fetch aur parse likhna.
  // Server ka text (customer, description) cleanText() se sanitize karna.
  throw new Error('Billing list is not implemented for the real backend yet.');
}

export async function createInvoice(input: NewInvoiceInput): Promise<Invoice> {
  if (isMock()) {
    await wait(500);
    const invoice: Invoice = {
      invoiceId: `INV-${short()}`,
      ...input,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    store().push(invoice);
    return invoice;
  }
  requireBilling();
  throw new Error('Creating invoices is not implemented for the real backend yet.');
}

// Same eventId dobara aaye toh dobara charge nahi hota (idempotent)
export async function payInvoice(
  invoiceId: string,
  eventId: string,
  simulate: SimulateMode = 'none'
): Promise<PayResult> {
  if (isMock()) {
    await wait(900);
    const invoice = store().find((i) => i.invoiceId === invoiceId);
    if (!invoice) throw new TransactionError('Invoice not found.', 'rolled_back');

    if (invoice.paymentEventId === eventId) return { outcome: 'already_paid', invoice };
    if (invoice.status === 'paid') throw new TransactionError('This invoice is already paid.', 'rolled_back');
    if (invoice.status === 'void') throw new TransactionError('A void invoice cannot be paid.', 'rolled_back');

    if (simulate === 'rollback') throw new TransactionError('Payment failed on the server.', 'rolled_back');
    if (simulate === 'timeout') throw new TransactionError('The request timed out.', 'unknown');

    invoice.status = 'paid';
    invoice.paidAt = new Date().toISOString();
    invoice.paymentEventId = eventId;

    if (simulate === 'timeout_saved') throw new TransactionError('The request timed out.', 'unknown');
    return { outcome: 'paid', invoice };
  }
  requireBilling();
  throw new Error('Payments are not implemented for the real backend yet.');
}