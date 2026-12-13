import { Types } from "mongoose";
import { getBillingModels } from "../models/billing.models.js";
import { calculateInvoiceTotals, paiseToRupees, rupeesToPaise } from "../utils/money.js";
import type { Connection } from "mongoose";

function models(db: Connection) {
  return getBillingModels(db);
}

function toInvoiceDto(doc: any) {
  const x = doc.toObject ? doc.toObject() : doc;
  return {
    ...x,
    subtotal: paiseToRupees(x.subtotalPaise),
    tax: paiseToRupees(x.taxPaise),
    discount: paiseToRupees(x.discountPaise),
    total: paiseToRupees(x.totalPaise),
    amountPaid: paiseToRupees(x.amountPaidPaise),
    balanceDue: paiseToRupees(x.totalPaise - x.amountPaidPaise),
    items: x.items.map((item: any) => ({
      ...item,
      unitPrice: paiseToRupees(item.unitPricePaise),
      lineSubtotal: paiseToRupees(item.lineSubtotalPaise),
      taxAmount: paiseToRupees(item.taxPaise),
    })),
  };
}

function buildItems(items: any[], totals: ReturnType<typeof calculateInvoiceTotals>) {
  return items.map((item, index) => ({
    description: item.description,
    quantity: item.quantity,
    unitPricePaise: rupeesToPaise(item.unitPrice),
    taxRate: item.taxRate,
    lineSubtotalPaise: totals.itemTotals[index].lineSubtotalPaise,
    taxPaise: totals.itemTotals[index].taxPaise,
  }));
}

async function nextInvoiceNumber(Invoice: any, organizationId: string) {
  const year = new Date().getFullYear();
  const prefix = `LG-${year}-`;
  const last = await Invoice.findOne({ organizationId, invoiceNumber: new RegExp(`^${prefix}`) })
    .sort({ createdAt: -1 }).select("invoiceNumber").lean();
  const lastNumber = last?.invoiceNumber ? Number(last.invoiceNumber.split("-").pop()) : 0;
  return `${prefix}${String(lastNumber + 1).padStart(5, "0")}`;
}

export async function createInvoice(db: Connection, organizationId: string, userId: string, input: any) {
  const { Invoice } = models(db);
  const totals = calculateInvoiceTotals(input.items, input.discount ?? 0);
  const invoiceNumber = await nextInvoiceNumber(Invoice, organizationId);
  const doc = await Invoice.create({
    organizationId,
    invoiceNumber,
    customer: input.customer,
    items: buildItems(input.items, totals),
    subtotalPaise: totals.subtotalPaise,
    taxPaise: totals.taxPaise,
    discountPaise: totals.discountPaise,
    totalPaise: totals.totalPaise,
    currency: "INR",
    status: "ISSUED",
    dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
    notes: input.notes,
    createdBy: userId,
  });
  return toInvoiceDto(doc);
}

export async function listInvoices(db: Connection, organizationId: string, query: any) {
  const { Invoice } = models(db);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter: any = { organizationId };
  if (query.status) filter.status = query.status;
  const [docs, total] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Invoice.countDocuments(filter),
  ]);
  return { invoices: docs.map(toInvoiceDto), pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function getInvoice(db: Connection, organizationId: string, invoiceId: string) {
  if (!Types.ObjectId.isValid(invoiceId)) return null;
  const { Invoice } = models(db);
  const doc = await Invoice.findOne({ _id: invoiceId, organizationId });
  return doc ? toInvoiceDto(doc) : null;
}

export async function getInvoiceDocument(db: Connection, organizationId: string, invoiceId: string) {
  if (!Types.ObjectId.isValid(invoiceId)) return null;
  const { Invoice } = models(db);
  return Invoice.findOne({ _id: invoiceId, organizationId });
}

export async function updateInvoice(db: Connection, organizationId: string, invoiceId: string, input: any) {
  const { Invoice } = models(db);
  const doc = await Invoice.findOne({ _id: invoiceId, organizationId });
  if (!doc) return null;
  if (doc.status !== "ISSUED" && doc.status !== "DRAFT") throw new Error("Only unpaid invoices can be edited");
  const nextItems = input.items ?? doc.items.map((x: any) => ({
    description: x.description, quantity: x.quantity,
    unitPrice: paiseToRupees(x.unitPricePaise), taxRate: x.taxRate,
  }));
  const discount = input.discount ?? paiseToRupees(doc.discountPaise);
  const totals = calculateInvoiceTotals(nextItems, discount);
  if (input.customer) doc.customer = input.customer;
  doc.items = buildItems(nextItems, totals);
  doc.subtotalPaise = totals.subtotalPaise;
  doc.taxPaise = totals.taxPaise;
  doc.discountPaise = totals.discountPaise;
  doc.totalPaise = totals.totalPaise;
  if (input.dueDate) doc.dueDate = new Date(input.dueDate);
  if (input.notes !== undefined) doc.notes = input.notes;
  await doc.save();
  return toInvoiceDto(doc);
}

export async function createPayment(db: Connection, organizationId: string, userId: string, invoiceId: string, method: string) {
  const { Invoice, Payment } = models(db);
  const invoice = await Invoice.findOne({ _id: invoiceId, organizationId });
  if (!invoice) return { error: "NOT_FOUND" as const };
  if (invoice.status === "CANCELLED" || invoice.status === "PAID") return { error: "NOT_PAYABLE" as const };
  const balance = invoice.totalPaise - invoice.amountPaidPaise;
  if (balance <= 0) return { error: "NOT_PAYABLE" as const };
  const payment = await Payment.create({
    organizationId, invoiceId: invoice._id, amountPaise: balance,
    currency: "INR", method, status: "PENDING", provider: "DEMO", createdBy: userId,
  });
  return { payment: { ...payment.toObject(), amount: paiseToRupees(payment.amountPaise) } };
}

export async function confirmPayment(db: Connection, organizationId: string, paymentId: string, outcome: "SUCCESS" | "FAILED", idempotencyKey?: string) {
  const { Invoice, Payment } = models(db);
  const payment = await Payment.findOne({ _id: paymentId, organizationId });
  if (!payment) return { error: "NOT_FOUND" as const };
  if (payment.status !== "PENDING") return { payment, alreadyProcessed: true };
  if (idempotencyKey) payment.idempotencyKey = idempotencyKey;
  payment.status = outcome;
  payment.confirmedAt = new Date();
  await payment.save();

  if (outcome === "SUCCESS") {
    const invoice = await Invoice.findOne({ _id: payment.invoiceId, organizationId });
    if (!invoice) throw new Error("Invoice linked to payment was not found");
    invoice.amountPaidPaise = Math.min(invoice.totalPaise, invoice.amountPaidPaise + payment.amountPaise);
    invoice.status = invoice.amountPaidPaise >= invoice.totalPaise ? "PAID" : "PARTIALLY_PAID";
    await invoice.save();
  }
  return { payment, alreadyProcessed: false };
}

export async function listPayments(db: Connection, organizationId: string, invoiceId: string) {
  const { Invoice, Payment } = models(db);
  const invoice = await Invoice.findOne({ _id: invoiceId, organizationId }).select("_id");
  if (!invoice) return null;
  const docs = await Payment.find({ invoiceId: invoice._id, organizationId }).sort({ createdAt: -1 }).lean();
  return docs.map((p: any) => ({ ...p, amount: paiseToRupees(p.amountPaise) }));
}
