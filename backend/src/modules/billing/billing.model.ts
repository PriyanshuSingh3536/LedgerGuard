
import type { Connection, Model } from "mongoose";

import { getTenantModel } from "../../config/tenant-model.js";

import { invoiceSchema } from "./invoice.schema.js";
import { paymentSchema } from "./payment.schema.js";

import type {
  Invoice,
  Payment,
} from "./billing.types.js";

export function getBillingModels(connection: Connection): {
  InvoiceModel: Model<Invoice>;
  PaymentModel: Model<Payment>;
} {
  const InvoiceModel = getTenantModel<Invoice>(
    connection,
    "Invoice",
    invoiceSchema
  );

  const PaymentModel = getTenantModel<Payment>(
    connection,
    "Payment",
    paymentSchema
  );

  return {
    InvoiceModel,
    PaymentModel,
  };
}
