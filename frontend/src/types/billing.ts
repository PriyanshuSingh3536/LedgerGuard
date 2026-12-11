// Provisional: backend ke invoice.schema.ts / payment.schema.ts dekhkar badalna hai
export type InvoiceStatus = 'open' | 'paid' | 'overdue' | 'void';

export interface Invoice {
  invoiceId: string;
  customer: string;
  description?: string;
  currency: string;
  amount: number; // minor units
  status: InvoiceStatus;
  dueDate?: string; // ISO
  createdAt?: string;
  paidAt?: string;
  paymentEventId?: string; // jis payment request ne ise paid kiya
}

export interface NewInvoiceInput {
  customer: string;
  description?: string;
  currency: string;
  amount: number;
  dueDate?: string;
}

export type PayOutcome = 'paid' | 'already_paid';
export interface PayResult { outcome: PayOutcome; invoice: Invoice }