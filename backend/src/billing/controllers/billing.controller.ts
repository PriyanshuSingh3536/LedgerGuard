import type { Response } from "express";
import type { BillingRequest } from "../types/billing-request.js";
import { createInvoiceSchema, updateInvoiceSchema, createPaymentSchema, confirmPaymentSchema } from "../validation/billing.schemas.js";
import * as service from "../services/billing.service.js";
import { getInvoiceDocument } from "../services/billing.service.js";
import { streamInvoicePdf } from "../services/invoice-pdf.service.js";

const bad = (res: Response, message: string, details?: unknown) =>
  res.status(400).json({ success: false, message, ...(details ? { details } : {}) });

export async function create(req: BillingRequest, res: Response) {
  const parsed = createInvoiceSchema.safeParse(req.body);
  if (!parsed.success) return bad(res, "Invalid invoice data", parsed.error.flatten());
  try {
    const data = await service.createInvoice(req.tenantDb!, req.auth!.organizationId, req.auth!.userId, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (e: any) {
    return bad(res, e.message || "Could not create invoice");
  }
}

export async function list(req: BillingRequest, res: Response) {
  const data = await service.listInvoices(req.tenantDb!, req.auth!.organizationId, req.query);
  return res.json({ success: true, data });
}

export async function get(req: BillingRequest, res: Response) {
  const data = await service.getInvoice(req.tenantDb!, req.auth!.organizationId, String(req.params.invoiceId));
  if (!data) return res.status(404).json({ success: false, message: "Invoice not found" });
  return res.json({ success: true, data });
}

export async function update(req: BillingRequest, res: Response) {
  const parsed = updateInvoiceSchema.safeParse(req.body);
  if (!parsed.success) return bad(res, "Invalid invoice update", parsed.error.flatten());
  try {
    const data = await service.updateInvoice(req.tenantDb!, req.auth!.organizationId, String(req.params.invoiceId), parsed.data);
    if (!data) return res.status(404).json({ success: false, message: "Invoice not found" });
    return res.json({ success: true, data });
  } catch (e: any) {
    return bad(res, e.message || "Could not update invoice");
  }
}

export async function pdf(req: BillingRequest, res: Response) {
  const invoice = await getInvoiceDocument(req.tenantDb!, req.auth!.organizationId, String(req.params.invoiceId));
  if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
  return streamInvoicePdf(invoice.toObject(), res);
}

export async function startPayment(req: BillingRequest, res: Response) {
  const parsed = createPaymentSchema.safeParse(req.body ?? {});
  if (!parsed.success) return bad(res, "Invalid payment request", parsed.error.flatten());
  const result = await service.createPayment(req.tenantDb!, req.auth!.organizationId, req.auth!.userId, String(req.params.invoiceId), parsed.data.method);
  if (result.error === "NOT_FOUND") return res.status(404).json({ success: false, message: "Invoice not found" });
  if (result.error === "NOT_PAYABLE") return res.status(409).json({ success: false, message: "Invoice is not payable" });
  return res.status(201).json({ success: true, data: result.payment, message: "Demo payment created; no money has been collected." });
}

export async function confirm(req: BillingRequest, res: Response) {
  const parsed = confirmPaymentSchema.safeParse(req.body);
  if (!parsed.success) return bad(res, "Invalid payment confirmation", parsed.error.flatten());
  const result = await service.confirmPayment(
    req.tenantDb!, req.auth!.organizationId, String(req.params.paymentId), parsed.data.outcome,
    req.header("Idempotency-Key") || undefined
  );
  if (result.error === "NOT_FOUND") return res.status(404).json({ success: false, message: "Payment not found" });
  return res.json({ success: true, data: result.payment, alreadyProcessed: result.alreadyProcessed });
}

export async function payments(req: BillingRequest, res: Response) {
  const data = await service.listPayments(req.tenantDb!, req.auth!.organizationId, String(req.params.invoiceId));
  if (!data) return res.status(404).json({ success: false, message: "Invoice not found" });
  return res.json({ success: true, data });
}
