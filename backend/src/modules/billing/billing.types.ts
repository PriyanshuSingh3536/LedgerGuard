
export type InvoiceStatus =
  | "draft"
  | "issued"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export type PaymentStatus =
  | "pending"
  | "successful"
  | "failed";

export type PaymentMethod =
  | "cash"
  | "bank_transfer"
  | "cheque"
  | "other";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitAmount: number;
  amount: number;
}

export interface Invoice {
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
  issueDate: Date;
  dueDate: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Payment {
  invoiceId: string;
  paymentId: string;
  idempotencyKey: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  reference?: string;
  notes?: string;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateInvoiceInput {
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  currency: string;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitAmount: number;
  }>;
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
