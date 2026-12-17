
import assert from "node:assert/strict";
import { mock } from "node:test";

let connectionCalls = 0;
let invoiceFindCalls = 0;
let paymentFindCalls = 0;
let paymentCreateCalls = 0;
let invoiceSaveCalls = 0;
let commitCount = 0;
let rollbackCount = 0;
let endSessionCount = 0;
let ledgerPostCalls = 0;

let existingPayment: any = null;
let paymentIdMatch: any = null;
let idempotencyMatch: any = null;
let invoiceRecord: any = null;
let createError: Error | null = null;
let duplicateKeyError: Error | null = null;
let recoverPaymentAfterDuplicate = false;

// Preserve the original transaction behavior for every test.
const originalWithTransaction = async (
  callback: () => Promise<void>
): Promise<void> => {
  try {
    await callback();
    commitCount++;
  } catch (error) {
    rollbackCount++;
    throw error;
  }
};

const fakeSession = {
  withTransaction: originalWithTransaction,

  endSession: async () => {
    endSessionCount++;
  },
};

const fakeConnection = {
  startSession: async () => fakeSession,
};

function resetTestState(): void {
  connectionCalls = 0;
  invoiceFindCalls = 0;
  paymentFindCalls = 0;
  paymentCreateCalls = 0;
  invoiceSaveCalls = 0;
  commitCount = 0;
  rollbackCount = 0;
  endSessionCount = 0;
  ledgerPostCalls = 0;

  existingPayment = null;
  paymentIdMatch = null;
  idempotencyMatch = null;
  createError = null;
  duplicateKeyError = null;
  recoverPaymentAfterDuplicate = false;

  // Restore transaction behavior before every test.
  fakeSession.withTransaction = originalWithTransaction;

  invoiceRecord = {
    _id: "invoice-101",
    invoiceNumber: "INV-101",
    currency: "INR",
    totalAmount: 10000,
    amountPaid: 0,
    balanceDue: 10000,
    status: "issued",

    save: async () => {
      invoiceSaveCalls++;
    },
  };
}

mock.module("../src/config/database.js", {
  namedExports: {
    getTenantConnection: async () => {
      connectionCalls++;
      return fakeConnection;
    },
  },
});

mock.module("../src/modules/billing/billing.model.js", {
  namedExports: {
    getBillingModels: () => ({
      InvoiceModel: {
        findOne: () => ({
          session: async () => {
            invoiceFindCalls++;
            return invoiceRecord;
          },
        }),
      },

      PaymentModel: {
        findOne: (query: any) => {
  paymentFindCalls++;

  const matchedPayment = query.paymentId
    ? paymentIdMatch ?? existingPayment
    : query.idempotencyKey
      ? idempotencyMatch ?? existingPayment
      : existingPayment;

  return {
    session: async () => {
      return recoverPaymentAfterDuplicate
        ? null
        : matchedPayment;
    },

    then: (
      resolve: (value: any) => any,
      reject?: (reason: any) => any
    ) => {
      return Promise.resolve(matchedPayment).then(
        resolve,
        reject
      );
    },
  };
},

        create: async (documents: any[]) => {
          paymentCreateCalls++;

          if (duplicateKeyError) {
            throw duplicateKeyError;
          }

          if (createError) {
            throw createError;
          }

          return [
            {
              ...documents[0],
              _id: "payment-document-101",
            },
          ];
        },
      },
    }),
  },
});

mock.module("../src/modules/ledger/ledger.service.js", {
  namedExports: {
    postLedgerTransactionInSession: async () => {
      ledgerPostCalls++;
    },
  },
});
const { recordPayment } = await import(
  "../src/modules/billing/payment.service.js"
);

function validInput() {
  return {
    invoiceId: "invoice-101",
    paymentId: "PAY-101",
    idempotencyKey: "IDEMP-101",
    amount: 4000,
    currency: "INR",
    method: "cash" as const,
    status: "successful" as "successful" | "failed",
  };
}

async function runTests(): Promise<void> {
  // Test 1: Successful payment.
  resetTestState();

  const result = await recordPayment("company-A", validInput());

  assert.equal(result.payment.paymentId, "PAY-101");
  assert.equal(result.duplicate, false);
  assert.equal(invoiceRecord.amountPaid, 4000);
  assert.equal(invoiceRecord.balanceDue, 6000);
  assert.equal(invoiceRecord.status, "partially_paid");
  assert.equal(invoiceSaveCalls, 1);
  assert.equal(paymentCreateCalls, 1);
  assert.equal(commitCount, 1);
  assert.equal(rollbackCount, 0);
  assert.equal(endSessionCount, 1);

  console.log("PASS: Successful payment updates invoice balance");

  // Test 2: Full payment.
  resetTestState();

  const fullPayment = validInput();
  fullPayment.amount = 10000;

  await recordPayment("company-A", fullPayment);

  assert.equal(invoiceRecord.amountPaid, 10000);
  assert.equal(invoiceRecord.balanceDue, 0);
  assert.equal(invoiceRecord.status, "paid");

  console.log("PASS: Full payment marks invoice as paid");

  // Test 3: Failed payment does not update invoice.
  resetTestState();

  const failedPayment = validInput();
  failedPayment.status = "failed";

  await recordPayment("company-A", failedPayment);

  assert.equal(invoiceRecord.amountPaid, 0);
  assert.equal(invoiceRecord.balanceDue, 10000);
  assert.equal(invoiceRecord.status, "issued");
  assert.equal(invoiceSaveCalls, 0);
  assert.equal(paymentCreateCalls, 1);

  console.log("PASS: Failed payment does not change invoice balance");

  // Test 4: Overpayment rejected.
  resetTestState();

  const overpayment = validInput();
  overpayment.amount = 12000;

  await assert.rejects(
    recordPayment("company-A", overpayment),
    /Payment exceeds the invoice balance due/
  );

  assert.equal(invoiceSaveCalls, 0);
  assert.equal(paymentCreateCalls, 0);
  assert.equal(rollbackCount, 1);

  console.log("PASS: Overpayment is rejected");

  // Test 5: Currency mismatch rejected.
  resetTestState();

  const wrongCurrency = validInput();
  wrongCurrency.currency = "USD";

  await assert.rejects(
    recordPayment("company-A", wrongCurrency),
    /Payment currency does not match invoice currency/
  );

  assert.equal(paymentCreateCalls, 0);

  console.log("PASS: Currency mismatch is rejected");

  // Test 6: Cancelled invoice rejected.
  resetTestState();

  invoiceRecord.status = "cancelled";

  await assert.rejects(
    recordPayment("company-A", validInput()),
    /Cannot record payment for an invoice with cancelled status/
  );

  assert.equal(paymentCreateCalls, 0);

  console.log("PASS: Cancelled invoice payment is rejected");

  // Test 7: Draft invoice rejected.
  resetTestState();

  invoiceRecord.status = "draft";

  await assert.rejects(
    recordPayment("company-A", validInput()),
    /Cannot record payment for an invoice with draft status/
  );

  assert.equal(paymentCreateCalls, 0);

  console.log("PASS: Draft invoice payment is rejected");

  // Test 8: Identical duplicate request is idempotent.
  resetTestState();

  existingPayment = {
    ...validInput(),
    invoiceId: "invoice-101",
    _id: "existing-payment-101",
  };

  const duplicateResult = await recordPayment(
    "company-A",
    validInput()
  );

  assert.equal(
    duplicateResult.payment._id,
    "existing-payment-101"
  );
  assert.equal(duplicateResult.duplicate, true);
  assert.equal(paymentCreateCalls, 0);
  assert.equal(invoiceSaveCalls, 0);

  console.log("PASS: Duplicate payment retry does not create another payment");

  // Test 9: Concurrent duplicate request recovers existing payment.
  resetTestState();

  existingPayment = {
    ...validInput(),
    _id: "concurrent-payment-101",
  };

  recoverPaymentAfterDuplicate = true;

  duplicateKeyError = Object.assign(
    new Error("E11000 duplicate key error"),
    { code: 11000 }
  );

  const concurrentResult = await recordPayment(
    "company-A",
    validInput()
  );

  assert.equal(
    concurrentResult.payment._id,
    "concurrent-payment-101"
  );
  assert.equal(concurrentResult.duplicate, true);
  assert.equal(paymentCreateCalls, 1);
  assert.equal(paymentFindCalls, 4);
  assert.equal(rollbackCount, 1);
  assert.equal(endSessionCount, 1);

  console.log("PASS: Concurrent duplicate payment is recovered");

  // Test 10: Payment creation failure rolls back invoice update.
  resetTestState();

  createError = new Error("Payment storage failed");

  await assert.rejects(
    recordPayment("company-A", validInput()),
    /Payment storage failed/
  );

  assert.equal(rollbackCount, 1);
  assert.equal(endSessionCount, 1);

  console.log("PASS: Payment storage failure rolls back transaction");

  // Test 11: Invalid payment amount rejected before DB access.
  resetTestState();

  const invalidAmount = validInput();
  invalidAmount.amount = -100;

  await assert.rejects(
    recordPayment("company-A", invalidAmount),
    /Payment amount must be a positive safe integer/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid payment amount is rejected");

    // Test 12: Different records matching paymentId and idempotencyKey are rejected.
  resetTestState();

  paymentIdMatch = {
    ...validInput(),
    paymentId: "PAY-101",
    idempotencyKey: "IDEMP-OLD",
    _id: "payment-record-A",
  };

  idempotencyMatch = {
    ...validInput(),
    paymentId: "PAY-OLD",
    idempotencyKey: "IDEMP-101",
    _id: "payment-record-B",
  };

  await assert.rejects(
    recordPayment("company-A", validInput())
  );

  assert.equal(paymentCreateCalls, 0);
  assert.equal(invoiceSaveCalls, 0);
  assert.equal(rollbackCount, 1);

  console.log("PASS: Conflicting payment ID and idempotency key are rejected");

  console.log("\nAll payment service tests passed!");
}

void runTests().catch((error) => {
  console.error("Payment service tests failed:", error);
  process.exitCode = 1;
});
