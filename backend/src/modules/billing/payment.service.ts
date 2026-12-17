
import { getTenantConnection } from "../../config/database.js";
import { getBillingModels } from "./billing.model.js";
import { postLedgerTransactionInSession } from "../ledger/ledger.service.js";

import type { RecordPaymentInput } from "./billing.types.js";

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

  if (!["cash", "bank_transfer", "cheque", "other"].includes(input.method)) {
    throw new Error("Invalid payment method");
  }

  if (!["successful", "failed"].includes(input.status)) {
    throw new Error("Invalid payment status");
  }


  if (input.status === "successful" && input.method === "other") {

    throw new Error("Successful payments using method 'other' require an account mapping");

  }
}

function isSamePaymentRequest(
  existingPayment: any,
  input: RecordPaymentInput
): boolean {
  return (
    existingPayment.paymentId === input.paymentId.trim() &&
    existingPayment.idempotencyKey === input.idempotencyKey.trim() &&
    String(existingPayment.invoiceId) === input.invoiceId.trim() &&
    existingPayment.amount === input.amount &&
    existingPayment.currency === input.currency.toUpperCase() &&
    existingPayment.method === input.method &&
    existingPayment.status === input.status &&
    (existingPayment.reference ?? "") === (input.reference?.trim() ?? "") &&
    (existingPayment.notes ?? "") === (input.notes?.trim() ?? "")
  );
}

function findExistingPayment(
  paymentIdMatch: any,
  idempotencyMatch: any
): any | undefined {
  if (
    paymentIdMatch &&
    idempotencyMatch &&
    String(paymentIdMatch._id) !== String(idempotencyMatch._id)
  ) {
    throw new Error(
      "Payment ID and idempotency key belong to different payments"
    );
  }

  return paymentIdMatch ?? idempotencyMatch;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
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

  type PaymentResult = {
    payment: InstanceType<typeof PaymentModel>;
    duplicate: boolean;
  };

  try {
    let paymentResult: PaymentResult | undefined;

    try {
      await session.withTransaction(async () => {
        const paymentIdMatch = await PaymentModel.findOne({
          paymentId: input.paymentId.trim(),
        }).session(session);

        const idempotencyMatch = await PaymentModel.findOne({
          idempotencyKey: input.idempotencyKey.trim(),
        }).session(session);

        const existingPayment = findExistingPayment(
          paymentIdMatch,
          idempotencyMatch
        );

        if (existingPayment) {
          if (!isSamePaymentRequest(existingPayment, input)) {
            throw new Error(
              "Payment ID or idempotency key was already used with different data"
            );
          }

          paymentResult = {
            payment: existingPayment,
            duplicate: true,
          };
          return;
        }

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

          if (
            !Number.isSafeInteger(newAmountPaid) ||
            !Number.isSafeInteger(newBalanceDue)
          ) {
            throw new Error("Payment totals exceed the safe integer range");
          }

          invoice.amountPaid = newAmountPaid;
          invoice.balanceDue = newBalanceDue;
          invoice.status = newBalanceDue === 0 ? "paid" : "partially_paid";

          await invoice.save({ session });
        }

        const [payment] = await PaymentModel.create(
          [
            {
              invoiceId: input.invoiceId.trim(),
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

                // Post successful payments to the ledger in the same transaction.
        if (input.status === "successful") {
          const debitAccount =
            input.method === "cash" ? "CASH" : "BANK";

          await postLedgerTransactionInSession(connection, session, {
            eventId: `payment:${payment._id}`,
            transactionId: `payment_${payment._id}`,
            currency: input.currency.toUpperCase(),
            description: `Payment ${input.paymentId.trim()} for invoice ${invoice.invoiceNumber}`,
            entries: [
              {
                accountId: debitAccount,
                side: "debit",
                amount: input.amount,
              },
              {
                accountId: "ACCOUNTS_RECEIVABLE",
                side: "credit",
                amount: input.amount,
              },
            ],
          });
        }
paymentResult = {
          payment,
          duplicate: false,
        };
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error;
      }

      // Recover a concurrent request that inserted the same payment first.
      const paymentIdMatch = await PaymentModel.findOne({
        paymentId: input.paymentId.trim(),
      });

      const idempotencyMatch = await PaymentModel.findOne({
        idempotencyKey: input.idempotencyKey.trim(),
      });

      const existingPayment = findExistingPayment(
        paymentIdMatch,
        idempotencyMatch
      );

      if (!existingPayment) {
        throw error;
      }

      if (!isSamePaymentRequest(existingPayment, input)) {
        throw new Error(
          "Payment ID or idempotency key was already used with different data"
        );
      }

      paymentResult = {
        payment: existingPayment,
        duplicate: true,
      };
    }

    if (!paymentResult) {
      throw new Error("Payment record was not created");
    }

    return paymentResult;
  } finally {
    await session.endSession();
  }
}
