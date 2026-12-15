import { postLedgerTransactionInSession } from "../ledger/ledger.service.js";
import { getTenantConnection } from "../../config/database.js";
import { getBillingModels } from "./billing.model.js";

import type {
  CreateInvoiceInput,
} from "./billing.types.js";

// Validate invoice input.
function validateInvoiceInput(input: CreateInvoiceInput): void {
  if (!input.invoiceNumber?.trim()) {
    throw new Error("Invoice number is required");
  }

  if (!input.customerId?.trim()) {
    throw new Error("Customer ID is required");
  }

  if (!input.customerName?.trim()) {
    throw new Error("Customer name is required");
  }

  if (!/^[A-Z]{3}$/i.test(input.currency)) {
    throw new Error("A valid three-letter currency code is required");
  }

  if (!Array.isArray(input.lineItems) || input.lineItems.length === 0) {
    throw new Error("At least one invoice line item is required");
  }

  for (const item of input.lineItems) {
    if (!item.description?.trim()) {
      throw new Error("Line item description is required");
    }

    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new Error("Quantity must be a positive safe integer");
    }

    if (!Number.isSafeInteger(item.unitAmount) || item.unitAmount < 0) {
      throw new Error("Unit amount must be a non-negative safe integer");
    }

    const amount = item.quantity * item.unitAmount;

    if (!Number.isSafeInteger(amount)) {
      throw new Error("Line item amount exceeds the safe integer range");
    }
  }

  const taxAmount = input.taxAmount ?? 0;
  const discountAmount = input.discountAmount ?? 0;

  if (!Number.isSafeInteger(taxAmount) || taxAmount < 0) {
    throw new Error("Tax amount must be a non-negative safe integer");
  }

  if (!Number.isSafeInteger(discountAmount) || discountAmount < 0) {
    throw new Error("Discount must be a non-negative safe integer");
  }

  const subtotal = input.lineItems.reduce(
    (total, item) => total + item.quantity * item.unitAmount,
    0
  );

  if (!Number.isSafeInteger(subtotal)) {
    throw new Error("Invoice subtotal exceeds the safe integer range");
  }

  if (discountAmount > subtotal) {
    throw new Error("Discount cannot exceed invoice subtotal");
  }

  const totalAmount = subtotal + taxAmount - discountAmount;

  if (!Number.isSafeInteger(totalAmount) || totalAmount <= 0) {
    throw new Error("Invoice total must be a positive safe integer");
  }

  const issueDate = new Date(input.issueDate);
  const dueDate = new Date(input.dueDate);

  if (
    !Number.isFinite(issueDate.getTime()) ||
    !Number.isFinite(dueDate.getTime())
  ) {
    throw new Error("Valid invoice dates are required");
  }

  if (dueDate < issueDate) {
    throw new Error("Due date cannot be before issue date");
  }

  if (
    input.customerEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail)
  ) {
    throw new Error("A valid customer email is required");
  }
}

// Create an invoice and its ledger transaction atomically.
export async function createInvoice(
  organizationId: string,
  input: CreateInvoiceInput
) {
  validateInvoiceInput(input);

  const connection = await getTenantConnection(organizationId);
  const { InvoiceModel } = getBillingModels(connection);

  const lineItems = input.lineItems.map((item) => ({
    description: item.description.trim(),
    quantity: item.quantity,
    unitAmount: item.unitAmount,
    amount: item.quantity * item.unitAmount,
  }));

  const subtotal = lineItems.reduce(
    (total, item) => total + item.amount,
    0
  );

  const taxAmount = input.taxAmount ?? 0;
  const discountAmount = input.discountAmount ?? 0;
  const totalAmount = subtotal + taxAmount - discountAmount;
  const revenueAmount = subtotal - discountAmount;

  const session = await connection.startSession();

  let createdInvoice: InstanceType<typeof InvoiceModel> | undefined;

  try {
    await session.withTransaction(async () => {
      const existingInvoice = await InvoiceModel.findOne({
        invoiceNumber: input.invoiceNumber.trim(),
      }).session(session);

      if (existingInvoice) {
        throw new Error("Invoice number already exists");
      }

      const [invoice] = await InvoiceModel.create(
        [
          {
            invoiceNumber: input.invoiceNumber.trim(),
            customerId: input.customerId.trim(),
            customerName: input.customerName.trim(),
            customerEmail: input.customerEmail?.trim().toLowerCase(),
            currency: input.currency.toUpperCase(),
            lineItems,
            subtotal,
            taxAmount,
            discountAmount,
            totalAmount,
            amountPaid: 0,
            balanceDue: totalAmount,
            status: "issued",
            issueDate: new Date(input.issueDate),
            dueDate: new Date(input.dueDate),
          },
        ],
        { session }
      );

      const entries = [
        {
          accountId: "ACCOUNTS_RECEIVABLE",
          side: "debit" as const,
          amount: totalAmount,
        },
        ...(revenueAmount > 0
          ? [{
              accountId: "SALES_REVENUE",
              side: "credit" as const,
              amount: revenueAmount,
            }]
          : []),
        ...(taxAmount > 0
          ? [{
              accountId: "TAX_PAYABLE",
              side: "credit" as const,
              amount: taxAmount,
            }]
          : []),
      ];

      await postLedgerTransactionInSession(connection, session, {
        eventId: `invoice:${invoice._id}`,
        transactionId: `invoice_${invoice._id}`,
        currency: input.currency.toUpperCase(),
        description: `Invoice ${input.invoiceNumber.trim()}`,
        entries,
      });

      createdInvoice = invoice;
    });

    if (!createdInvoice) {
      throw new Error("Invoice creation failed");
    }

    return createdInvoice;
  } finally {
    await session.endSession();
  }
}
export async function getInvoices(
  organizationId: string,
  page = 1,
  limit = 10,
  status?: string,
  customerId?: string
) {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error("Page must be a positive integer");
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("Limit must be between 1 and 100");
  }

  const allowedStatuses = [
    "draft",
    "issued",
    "partially_paid",
    "paid",
    "overdue",
    "cancelled",
  ];

  if (status && !allowedStatuses.includes(status)) {
    throw new Error("Invalid invoice status");
  }

  if (customerId !== undefined && !customerId.trim()) {
    throw new Error("Customer ID cannot be empty");
  }

  const connection = await getTenantConnection(organizationId);
  const { InvoiceModel } = getBillingModels(connection);

  const filter: Record<string, unknown> = {};

  if (status) {
    filter.status = status;
  }

  if (customerId) {
    filter.customerId = customerId.trim();
  }

  const skip = (page - 1) * limit;

  const [invoices, total] = await Promise.all([
    InvoiceModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    InvoiceModel.countDocuments(filter),
  ]);

  return {
    invoices,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
