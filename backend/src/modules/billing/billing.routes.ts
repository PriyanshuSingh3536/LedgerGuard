
import { Router } from "express";

import { authenticateToken } from "../../middleware/auth.middleware.js";
import { resolveTenant } from "../../middleware/tenant.middleware.js";
import { attachTenantDatabase } from "../../middleware/tenant-db.middleware.js";

import {
  createInvoice,
  getInvoices,
} from "./invoice.service.js";

import { recordPayment } from "./payment.service.js";

import type {
  CreateInvoiceInput,
  RecordPaymentInput,
  PaymentMethod,
} from "./billing.types.js";

const router = Router();

// Check whether a value is a valid object.
function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// Validate the structure of an invoice request.
function isCreateInvoiceInput(
  value: unknown
): value is CreateInvoiceInput {
  if (!isRecord(value)) {
    return false;
  }

  if (
    typeof value.invoiceNumber !== "string" ||
    typeof value.customerId !== "string" ||
    typeof value.customerName !== "string" ||
    typeof value.currency !== "string" ||
    typeof value.issueDate !== "string" ||
    typeof value.dueDate !== "string" ||
    !Array.isArray(value.lineItems) ||
    (value.customerEmail !== undefined &&
      typeof value.customerEmail !== "string") ||
    (value.taxAmount !== undefined &&
      typeof value.taxAmount !== "number") ||
    (value.discountAmount !== undefined &&
      typeof value.discountAmount !== "number")
  ) {
    return false;
  }

  return value.lineItems.every((item: unknown) => {
    if (!isRecord(item)) {
      return false;
    }

    return (
      typeof item.description === "string" &&
      typeof item.quantity === "number" &&
      typeof item.unitAmount === "number"
    );
  });
}

// Validate the structure of a payment request.
function isRecordPaymentInput(
  value: unknown
): value is RecordPaymentInput {
  if (!isRecord(value)) {
    return false;
  }

  const validMethods: PaymentMethod[] = [
    "cash",
    "bank_transfer",
    "cheque",
    "other",
  ];

  return (
    typeof value.invoiceId === "string" &&
    typeof value.paymentId === "string" &&
    typeof value.idempotencyKey === "string" &&
    typeof value.amount === "number" &&
    typeof value.currency === "string" &&
    typeof value.method === "string" &&
    validMethods.includes(value.method as PaymentMethod) &&
    (value.status === "successful" || value.status === "failed") &&
    (value.reference === undefined ||
      typeof value.reference === "string") &&
    (value.notes === undefined ||
      typeof value.notes === "string")
  );
}

// Check whether MongoDB returned a duplicate invoice-number error.
function isInvoiceNumberDuplicateError(
  error: unknown
): boolean {
  return (
    isRecord(error) &&
    error.code === 11000 &&
    isRecord(error.keyPattern) &&
    error.keyPattern.invoiceNumber === 1
  );
}

// Check whether MongoDB returned a duplicate payment-key error.
function isDuplicateKeyError(error: unknown): boolean {
  return (
    isRecord(error) &&
    error.code === 11000
  );
}

// Protect all billing endpoints with authentication and tenant isolation.
router.use(
  authenticateToken,
  resolveTenant,
  attachTenantDatabase
);

// Create an invoice for the authenticated tenant.
router.post("/invoices", async (req, res) => {
  const organizationId = req.tenantId;

  if (!organizationId) {
    res.status(403).json({
      success: false,
      message: "Tenant context is required",
      traceId: req.traceId,
    });
    return;
  }

  if (!isCreateInvoiceInput(req.body)) {
    res.status(400).json({
      success: false,
      message: "Invalid invoice request body",
      traceId: req.traceId,
    });
    return;
  }

  try {
    const invoice = await createInvoice(
      organizationId,
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      data: invoice,
      traceId: req.traceId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    const validationErrors = [
      "Invoice number is required",
      "Customer ID is required",
      "Customer name is required",
      "A valid three-letter currency code is required",
      "At least one invoice line item is required",
      "Line item description is required",
      "Quantity must be a positive safe integer",
      "Unit amount must be a non-negative safe integer",
      "Line item amount exceeds the safe integer range",
      "Tax amount must be a non-negative safe integer",
      "Discount must be a non-negative safe integer",
      "Invoice subtotal exceeds the safe integer range",
      "Discount cannot exceed invoice subtotal",
      "Invoice total must be a positive safe integer",
      "Valid invoice dates are required",
      "Due date cannot be before issue date",
      "A valid customer email is required",
    ];

    if (validationErrors.includes(message)) {
      res.status(400).json({
        success: false,
        message,
        traceId: req.traceId,
      });
      return;
    }

   if (
  message === "Invoice number already exists" ||
  isInvoiceNumberDuplicateError(error)
) {
      res.status(409).json({
        success: false,
        message: "Invoice number already exists",
        traceId: req.traceId,
      });
      return;
    }

    console.error("Create invoice error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create invoice",
      traceId: req.traceId,
    });
  }
});

// Retrieve paginated invoices for the authenticated tenant.
router.get("/invoices", async (req, res) => {
  const organizationId = req.tenantId;

  if (!organizationId) {
    res.status(403).json({
      success: false,
      message: "Tenant context is required",
      traceId: req.traceId,
    });
    return;
  }

  const pageParam = req.query.page;
  const limitParam = req.query.limit;
  const statusParam = req.query.status;
  const customerIdParam = req.query.customerId;

  if (
    (pageParam !== undefined && typeof pageParam !== "string") ||
    (limitParam !== undefined && typeof limitParam !== "string") ||
    (statusParam !== undefined && typeof statusParam !== "string") ||
    (customerIdParam !== undefined &&
      typeof customerIdParam !== "string")
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid invoice query parameters",
      traceId: req.traceId,
    });
    return;
  }

  const page = pageParam === undefined ? 1 : Number(pageParam);
  const limit = limitParam === undefined ? 10 : Number(limitParam);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    res.status(400).json({
      success: false,
      message: "Page must be positive and limit must be between 1 and 100",
      traceId: req.traceId,
    });
    return;
  }

  try {
    const result = await getInvoices(
      organizationId,
      page,
      limit,
      statusParam,
      customerIdParam
    );

    res.status(200).json({
      success: true,
      message: "Invoices retrieved successfully",
      data: result,
      traceId: req.traceId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (
      message === "Page must be a positive integer" ||
      message === "Limit must be between 1 and 100" ||
      message === "Invalid invoice status" ||
      message === "Customer ID cannot be empty"
    ) {
      res.status(400).json({
        success: false,
        message,
        traceId: req.traceId,
      });
      return;
    }

    console.error("Get invoices error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve invoices",
      traceId: req.traceId,
    });
  }
});

// Record an internal payment for an invoice.
router.post("/payments", async (req, res) => {
  const organizationId = req.tenantId;

  if (!organizationId) {
    res.status(403).json({
      success: false,
      message: "Tenant context is required",
      traceId: req.traceId,
    });
    return;
  }

  if (!isRecordPaymentInput(req.body)) {
    res.status(400).json({
      success: false,
      message: "Invalid payment request body",
      traceId: req.traceId,
    });
    return;
  }

  try {
    const result = await recordPayment(
      organizationId,
      req.body
    );

    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      message: result.duplicate
        ? "Payment already recorded"
        : "Payment recorded successfully",
      data: result.payment,
      traceId: req.traceId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    const validationErrors = [
      "Invoice ID is required",
      "Payment ID is required",
      "Idempotency key is required",
      "Payment amount must be a positive safe integer",
      "A valid three-letter currency code is required",
      "Invalid payment method",
      "Invalid payment status",
      "Payment totals exceed the safe integer range",
    ];

    if (validationErrors.includes(message)) {
      res.status(400).json({
        success: false,
        message,
        traceId: req.traceId,
      });
      return;
    }

    if (message === "Invoice not found") {
      res.status(404).json({
        success: false,
        message,
        traceId: req.traceId,
      });
      return;
    }

    const conflictErrors = [
      "Payment exceeds the invoice balance due",
      "Payment currency does not match invoice currency",
      "Payment ID or idempotency key was already used with different data",
      "Payment record was not created",
    ];

    if (
      conflictErrors.includes(message) ||
      message.startsWith("Cannot record payment for an invoice with ")
    ) {
      res.status(409).json({
        success: false,
        message,
        traceId: req.traceId,
      });
      return;
    }

    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message: "Payment ID or idempotency key already exists",
        traceId: req.traceId,
      });
      return;
    }

    console.error("Record payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to record payment",
      traceId: req.traceId,
    });
  }
});

export default router;
