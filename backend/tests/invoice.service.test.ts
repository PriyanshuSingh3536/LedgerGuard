
import assert from "node:assert/strict";
import { mock } from "node:test";

let connectionCalls = 0;
let findOneCalls = 0;
let createCalls = 0;
let findCalls = 0;
let countCalls = 0;
let ledgerPostCalls = 0;
let ledgerInput: any = null;

let existingInvoice: unknown = null;
let createError: Error | null = null;

const createdInvoices: unknown[] = [];

const mockInvoices = [
  { invoiceNumber: "INV-101", totalAmount: 10000 },
  { invoiceNumber: "INV-102", totalAmount: 5000 },
];

const fakeSession = {
  withTransaction: async (callback: () => Promise<void>) => {
    await callback();
  },
  endSession: async () => {},
};

const fakeConnection = {
  startSession: async () => fakeSession,
};

function resetTestState(): void {
  connectionCalls = 0;
  findOneCalls = 0;
  createCalls = 0;
  findCalls = 0;
  countCalls = 0;
  ledgerPostCalls = 0;
  ledgerInput = null;
  existingInvoice = null;
  createError = null;
  createdInvoices.length = 0;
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
            findOneCalls++;
            return existingInvoice;
          },
        }),

        create: async (documents: Record<string, unknown>[]) => {
          createCalls++;

          if (createError) {
            throw createError;
          }

          const invoice = {
            ...documents[0],
            _id: "invoice-test-101",
          };

          createdInvoices.push(invoice);
          return [invoice];
        },

        find: () => {
          findCalls++;

          return {
            sort: () => ({
              skip: () => ({
                limit: () => ({
                  lean: async () => mockInvoices,
                }),
              }),
            }),
          };
        },

        countDocuments: async () => {
          countCalls++;
          return 2;
        },
      },
    }),
  },
});

mock.module("../src/modules/ledger/ledger.service.js", {
  namedExports: {
    postLedgerTransactionInSession: async (
      _connection: unknown,
      _session: unknown,
      input: any
    ) => {
      ledgerPostCalls++;
      ledgerInput = input;
      return { transaction: {}, duplicate: false };
    },
  },
});
const { createInvoice, getInvoices } = await import(
  "../src/modules/billing/invoice.service.js"
);

function validInput() {
  return {
    invoiceNumber: "INV-TEST-101",
    customerId: "CUST-101",
    customerName: "ABC Technologies",
    customerEmail: "abc@example.com",
    currency: "INR",
    lineItems: [
      {
        description: "Software Development",
        quantity: 2,
        unitAmount: 5000,
      },
    ],
    taxAmount: 1000,
    discountAmount: 500,
    issueDate: "2026-12-01",
    dueDate: "2026-12-31",
  };
}

async function runTests(): Promise<void> {
  // Test 1: Successful invoice creation.
  resetTestState();

  const invoice = await createInvoice("company-A", validInput());

  assert.equal(invoice.invoiceNumber, "INV-TEST-101");
  assert.equal(invoice.subtotal, 10000);
  assert.equal(invoice.taxAmount, 1000);
  assert.equal(invoice.discountAmount, 500);
  assert.equal(invoice.totalAmount, 10500);
  assert.equal(invoice.amountPaid, 0);
  assert.equal(invoice.balanceDue, 10500);
  assert.equal(invoice.status, "issued");
  assert.equal(createCalls, 1);

  console.log("PASS: Invoice created with correct financial calculations");

  // Test 2: Multiple line items.
  resetTestState();

  const multipleItems = validInput();
  multipleItems.lineItems.push({
    description: "Consulting",
    quantity: 3,
    unitAmount: 2000,
  });

  const multiInvoice = await createInvoice("company-A", multipleItems);

  assert.equal(multiInvoice.subtotal, 16000);
  assert.equal(multiInvoice.totalAmount, 16500);

  console.log("PASS: Multiple line items calculated correctly");

  // Test 3: Duplicate invoice number.
  resetTestState();
  existingInvoice = { invoiceNumber: "INV-TEST-101" };

  await assert.rejects(
    createInvoice("company-A", validInput()),
    /Invoice number already exists/
  );

  assert.equal(createCalls, 0);

  console.log("PASS: Duplicate invoice number rejected");

  // Test 4: Invalid quantity.
  resetTestState();

  const invalidQuantity = validInput();
  invalidQuantity.lineItems[0].quantity = 0;

  await assert.rejects(
    createInvoice("company-A", invalidQuantity),
    /Quantity must be a positive safe integer/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid quantity rejected before database access");

  // Test 5: Unsafe line-item amount.
  resetTestState();

  const unsafeAmount = validInput();
  unsafeAmount.lineItems[0].quantity = Number.MAX_SAFE_INTEGER;
  unsafeAmount.lineItems[0].unitAmount = 2;

  await assert.rejects(
    createInvoice("company-A", unsafeAmount),
    /Line item amount exceeds the safe integer range/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Unsafe line-item amount rejected");

  // Test 6: Discount greater than subtotal.
  resetTestState();

  const excessiveDiscount = validInput();
  excessiveDiscount.discountAmount = 20000;

  await assert.rejects(
    createInvoice("company-A", excessiveDiscount),
    /Discount cannot exceed invoice subtotal/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Discount greater than subtotal rejected");

  // Test 7: Invalid invoice dates.
  resetTestState();

  const invalidDates = validInput();
  invalidDates.issueDate = "invalid-date";

  await assert.rejects(
    createInvoice("company-A", invalidDates),
    /Valid invoice dates are required/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid invoice dates rejected");

  // Test 8: Due date before issue date.
  resetTestState();

  const wrongDateOrder = validInput();
  wrongDateOrder.issueDate = "2026-12-31";
  wrongDateOrder.dueDate = "2026-12-01";

  await assert.rejects(
    createInvoice("company-A", wrongDateOrder),
    /Due date cannot be before issue date/
  );

  console.log("PASS: Due date before issue date rejected");

  // Test 9: Invoice storage failure.
  resetTestState();
  createError = new Error("Invoice storage failed");

  await assert.rejects(
    createInvoice("company-A", validInput()),
    /Invoice storage failed/
  );

  assert.equal(createCalls, 1);

  console.log("PASS: Invoice storage failure propagated");

  // Test 10: Invoice listing with pagination.
  resetTestState();

  const result = await getInvoices("company-A", 1, 10);

  assert.equal(result.invoices.length, 2);
  assert.equal(result.pagination.page, 1);
  assert.equal(result.pagination.limit, 10);
  assert.equal(result.pagination.total, 2);
  assert.equal(result.pagination.totalPages, 1);
  assert.equal(findCalls, 1);
  assert.equal(countCalls, 1);

  console.log("PASS: Invoice listing and pagination work");

  // Test 11: Invalid page.
  resetTestState();

  await assert.rejects(
    getInvoices("company-A", 0, 10),
    /Page must be a positive integer/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid pagination page rejected");

  // Test 12: Invalid limit.
  resetTestState();

  await assert.rejects(
    getInvoices("company-A", 1, 101),
    /Limit must be between 1 and 100/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid pagination limit rejected");

  // Test 13: Invalid status filter.
  resetTestState();

  await assert.rejects(
    getInvoices("company-A", 1, 10, "unknown"),
    /Invalid invoice status/
  );

  assert.equal(connectionCalls, 0);

  console.log("PASS: Invalid invoice status filter rejected");

  console.log("\nAll invoice service tests passed!");
}

void runTests().catch((error) => {
  console.error("Invoice service tests failed:", error);
  process.exitCode = 1;
});
