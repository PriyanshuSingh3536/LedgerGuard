
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  getTenantConnection,
  closeTenantConnection,
} from "../src/config/database.js";

import { getBillingModels } from "../src/modules/billing/billing.model.js";
import { createInvoice } from "../src/modules/billing/invoice.service.js";
import { recordPayment } from "../src/modules/billing/payment.service.js";

const organizationId = "ledgerguard-atlas-billing-integration-test";

async function runAtlasBillingIntegrationTest(): Promise<void> {
  const uniqueId = randomUUID();
  const invoiceNumber = `ATLAS-INV-${uniqueId}`;
  const paymentId = `ATLAS-PAY-${uniqueId}`;
  const idempotencyKey = `ATLAS-IDEM-${uniqueId}`;

  const connection = await getTenantConnection(organizationId);

  const { InvoiceModel, PaymentModel } = getBillingModels(connection);

  let invoiceDocumentId: string | undefined;

  try {
    // Ensure all billing indexes exist in the tenant database.
    await Promise.all([
      InvoiceModel.init(),
      PaymentModel.init(),
    ]);

    console.log("PASS: Invoice and payment indexes initialized");

    // Create a real invoice through the invoice service.
    const invoice = await createInvoice(organizationId, {
      invoiceNumber,
      customerId: `customer-${uniqueId}`,
      customerName: "Atlas Billing Integration Customer",
      customerEmail: "atlas-billing@example.com",
      currency: "INR",
      lineItems: [
        {
          description: "Atlas billing integration item",
          quantity: 2,
          unitAmount: 5000,
        },
      ],
      taxAmount: 1000,
      discountAmount: 500,
      issueDate: "2026-12-01T00:00:00.000Z",
      dueDate: "2026-12-31T00:00:00.000Z",
    });

    invoiceDocumentId = String(invoice._id);

    assert.equal(invoice.subtotal, 10000);
    assert.equal(invoice.taxAmount, 1000);
    assert.equal(invoice.discountAmount, 500);
    assert.equal(invoice.totalAmount, 10500);
    assert.equal(invoice.amountPaid, 0);
    assert.equal(invoice.balanceDue, 10500);
    assert.equal(invoice.status, "issued");

    console.log("PASS: Invoice created and calculated correctly in Atlas");

    // Record a successful payment through the payment service.
    const paymentInput = {
      invoiceId: invoiceDocumentId,
      paymentId,
      idempotencyKey,
      amount: 4000,
      currency: "INR",
      method: "bank_transfer" as const,
      status: "successful" as const,
      reference: `atlas-reference-${uniqueId}`,
      notes: "Atlas billing integration test",
    };

    const firstResult = await recordPayment(
      organizationId,
      paymentInput
    );

    assert.ok(firstResult.payment);
    assert.equal(firstResult.duplicate, false);
    assert.equal(firstResult.payment.paymentId, paymentId);
    assert.equal(firstResult.payment.amount, 4000);
    assert.equal(firstResult.payment.status, "successful");

    console.log("PASS: Successful payment recorded in Atlas");

    // Verify the invoice was updated by the same transaction.
    const updatedInvoice = await InvoiceModel.findById(
      invoiceDocumentId
    ).lean().exec();

    assert.ok(updatedInvoice, "Updated invoice was not found");
    assert.equal(updatedInvoice.amountPaid, 4000);
    assert.equal(updatedInvoice.balanceDue, 6500);
    assert.equal(updatedInvoice.status, "partially_paid");

    console.log("PASS: Invoice balance updated correctly");

    // Retry the exact same payment request.
    const retryResult = await recordPayment(
      organizationId,
      paymentInput
    );

    assert.ok(retryResult.payment);
    assert.equal(retryResult.duplicate, true);
    assert.equal(
      String(retryResult.payment._id),
      String(firstResult.payment._id)
    );

    console.log("PASS: Duplicate payment retry recognized");

    // Verify that retrying did not create another payment.
    const paymentCount = await PaymentModel.countDocuments({
      $or: [
        { paymentId },
        { idempotencyKey },
      ],
    });

    assert.equal(paymentCount, 1);

    // Verify that retrying did not update the invoice twice.
    const invoiceAfterRetry = await InvoiceModel.findById(
      invoiceDocumentId
    ).lean().exec();

    assert.ok(invoiceAfterRetry);
    assert.equal(invoiceAfterRetry.amountPaid, 4000);
    assert.equal(invoiceAfterRetry.balanceDue, 6500);
    assert.equal(invoiceAfterRetry.status, "partially_paid");

    console.log("PASS: Duplicate retry did not create another payment");
    console.log("PASS: Duplicate retry did not change invoice balance");

    console.log("\nMongoDB Atlas billing integration: VERIFIED");
    console.log("Tenant database:", connection.name);
  } finally {
    // Remove only the records created by this test.
    await PaymentModel.deleteMany({
      $or: [
        { paymentId },
        { idempotencyKey },
      ],
    });

    if (invoiceDocumentId) {
      await InvoiceModel.deleteOne({
        _id: invoiceDocumentId,
      });
    }

    await closeTenantConnection(organizationId);
  }
}

runAtlasBillingIntegrationTest().catch((error: unknown) => {
  console.error(
    "Atlas billing integration test failed:",
    error instanceof Error ? error.message : error
  );

  process.exitCode = 1;
});
