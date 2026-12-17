// Types mirror the backend's response shapes exactly.

export type Role = "admin" | "accountant" | "viewer";

export interface AuthUser {
  userId: string;
  email: string;
  organizationId: string;
  role: Role;
}

export interface LoginResult {
  token: string;
  user: AuthUser;
}

export interface RegisterResult {
  organization: {
    organizationId: string;
    name: string;
    email: string;
    provisioningStatus: string;
  };
  admin: { userId: string; email: string; role: string };
  tenant: { databaseName: string; provisioned: boolean };
}

/* ---------------- Ledger ---------------- */

export type EntrySide = "debit" | "credit";

export interface LedgerEntry {
  _id: string;
  transactionId: string;
  accountId: string;
  side: EntrySide;
  amount: number; // integer, minor units
  createdAt: string;
}

export interface LedgerTransaction {
  _id: string;
  eventId: string;
  transactionId: string;
  currency: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  entries: LedgerEntry[];
}

export interface LedgerPage {
  transactions: LedgerTransaction[];
  pagination: {
    currentPage: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };
}

export interface CreateLedgerTransactionInput {
  eventId: string;
  transactionId: string;
  currency: string;
  description?: string;
  entries: Array<{ accountId: string; side: EntrySide; amount: number }>;
}

export interface CreateLedgerTransactionResult {
  transaction: Omit<LedgerTransaction, "entries">;
  duplicate: boolean;
}

/* ---------------- Analytics ---------------- */

export interface UsageAnalytics {
  period: { from: string; to: string };
  summary: { totalTransactions: number };
  currencyBreakdown: Array<{
    currency: string;
    transactions: number;
    totalDebit: number;
    totalCredit: number;
  }>;
  dailyBreakdown: Array<{
    date: string; // YYYY-MM-DD (UTC)
    currency: string;
    transactions: number;
    totalDebit: number;
    totalCredit: number;
  }>;
}

/* ---------------- Billing ---------------- */

export type InvoiceStatus =
  | "draft"
  | "issued"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export type PaymentMethod = "cash" | "bank_transfer" | "cheque" | "other";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitAmount: number;
  amount: number;
}

export interface Invoice {
  _id: string; // payments reference this as invoiceId
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  currency: string;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoicePage {
  invoices: Invoice[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface CreateInvoiceInput {
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  currency: string;
  lineItems: Array<{ description: string; quantity: number; unitAmount: number }>;
  taxAmount?: number;
  discountAmount?: number;
  issueDate: string;
  dueDate: string;
}

export interface RecordPaymentInput {
  invoiceId: string;
  paymentId: string;
  idempotencyKey: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: "successful" | "failed";
  reference?: string;
  notes?: string;
}

export interface Payment {
  _id: string;
  invoiceId: string;
  paymentId: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: "pending" | "successful" | "failed";
}

/* ---------------- Realtime (Socket.IO) ---------------- */

export interface TransactionUpdate {
  transactionId: string;
  currency: string;
  amount: number;
  status: "success";
  createdAt: string;
}

export interface UsageUpdate {
  date: string;
  transactions: number;
  amount: number;
}
