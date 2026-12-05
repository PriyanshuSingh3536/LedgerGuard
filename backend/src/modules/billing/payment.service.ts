
import { getTenantConnection } from "../../config/database.js";
import { getBillingModels } from "./billing.model.js";

import type {
  RecordPaymentInput,
} from "./billing.types.js";

// Validate payment input.
function validatePaymentInput(input: RecordPaymentInput): void {
  if (!input.invoiceId?.trim()) {
    throw new Error("Invoice ID is required");
  }

  if (!input.paymentId?.trim()) {
    throw new Error("Payment ID is required");
  }

  if (!input.idempotencyKey?.trim()) {
    throw new Error("Idempotency key is required");
  }

  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new Error("Payment amount must be a positive safe integer");
  }

  if (!/^[A-Z]{3}$/i.test(input.currency)) {
    throw new Error("A valid three-letter currency code is required");
  }

  if (
    !["cash", "bank_transfer", "cheque", "other"].includes(input.method)
  ) {
    throw new Error("Invalid payment method");
  }

  if (!["successful", "failed"].includes(input.status)) {
    throw new Error("Invalid payment status");
  }
}

// Record an internal payment and update the invoice atomically.
export async function recordPayment(
  organizationId: string,
  input: RecordPaymentInput
) {
  validatePaymentInput(input);

  const connection = await getTenantConnection(organizationId);
  const { InvoiceModel, PaymentModel } = getBillingModels(connection);

  const session = await connection.startSession();

  try {
    let paymentResult:
      | InstanceType<typeof PaymentModel>
      | undefined;

    await session.withTransaction(async () => {
      // Check for an already recorded payment.
      const existingPayment = await PaymentModel.findOne({
        $or: [
          { paymentId: input.paymentId.trim() },
          { idempotencyKey: input.idempotencyKey.trim() },
        ],
      }).session(session);

      if (existingPayment) {
  const isSameRequest =
    existingPayment.paymentId === input.paymentId.trim() &&
    existingPayment.idempotencyKey === input.idempotencyKey.trim() &&
    existingPayment.invoiceId === input.invoiceId.trim() &&
    existingPayment.amount === input.amount &&
    existingPayment.currency === input.currency.toUpperCase() &&
    existingPayment.method === input.method &&
    existingPayment.status === input.status &&
    (existingPayment.reference ?? "") === (input.reference?.trim() ?? "") &&
    (existingPayment.notes ?? "") === (input.notes?.trim() ?? "");

  if (!isSameRequest) {
    throw new Error(
      "Payment ID or idempotency key was already used with different data"
    );
  }

  paymentResult = existingPayment;
  return;
}

      // Find and validate the invoice.
      const invoice = await InvoiceModel.findOne({
        _id: input.invoiceId,
      }).session(session);

      if (!invoice) {
        throw new Error("Invoice not found");
      }

      if (
  invoice.status === "draft" ||
  invoice.status === "cancelled" ||
  invoice.status === "paid"
) {
  throw new Error(
    `Cannot record payment for an invoice with ${invoice.status} status`
  );
}

      if (invoice.currency !== input.currency.toUpperCase()) {
        throw new Error("Payment currency does not match invoice currency");
      }

      if (input.status === "successful") {
        if (input.amount > invoice.balanceDue) {
          throw new Error("Payment exceeds the invoice balance due");
        }

        const newAmountPaid = invoice.amountPaid + input.amount;
        const newBalanceDue = invoice.totalAmount - newAmountPaid;

        if (!Number.isSafeInteger(newAmountPaid) ||
            !Number.isSafeInteger(newBalanceDue)) {
          throw new Error("Payment totals exceed the safe integer range");
        }

        invoice.amountPaid = newAmountPaid;
        invoice.balanceDue = newBalanceDue;

        invoice.status =
          newBalanceDue === 0 ? "paid" : "partially_paid";

        await invoice.save({ session });
      }

      // Store both successful and failed payment records.
      const [payment] = await PaymentModel.create(
        [
          {
            invoiceId: input.invoiceId,
            paymentId: input.paymentId.trim(),
            idempotencyKey: input.idempotencyKey.trim(),
            amount: input.amount,
            currency: input.currency.toUpperCase(),
            method: input.method,
            status: input.status,
            reference: input.reference?.trim(),
            notes: input.notes?.trim(),
            paidAt:
              input.status === "successful" ? new Date() : undefined,
          },
        ],
        { session }
      );

      paymentResult = payment;
    });

    if (!paymentResult) {
      throw new Error("Payment record was not created");
    }

    return paymentResult;
  } finally {
    await session.endSession();
  }
}
