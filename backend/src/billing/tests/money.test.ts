import assert from "node:assert/strict";
import { calculateInvoiceTotals, paiseToRupees, rupeesToPaise } from "../utils/money.js";

assert.equal(rupeesToPaise(10.25), 1025);
assert.equal(paiseToRupees(1025), 10.25);

const totals = calculateInvoiceTotals(
  [{ quantity: 2, unitPrice: 100, taxRate: 18 }, { quantity: 1, unitPrice: 50, taxRate: 0 }],
  10
);
assert.equal(totals.subtotalPaise, 25000);
assert.equal(totals.taxPaise, 3600);
assert.equal(totals.discountPaise, 1000);
assert.equal(totals.totalPaise, 27600);

assert.throws(() => calculateInvoiceTotals([{ quantity: 1, unitPrice: 100, taxRate: 0 }], 101));
console.log("Billing money tests passed.");
