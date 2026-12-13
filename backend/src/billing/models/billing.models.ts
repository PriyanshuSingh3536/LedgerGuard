import mongoose, { Schema, type Connection, type Model } from "mongoose";

const InvoiceItemSchema = new Schema(
  {
    description: { type: String, required: true, trim: true, maxlength: 250 },
    quantity: { type: Number, required: true, min: 0.01 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, min: 0, max: 100 },
    lineSubtotalPaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const InvoiceSchema = new Schema(
  {
    organizationId: { type: String, required: true, index: true },
    invoiceNumber: { type: String, required: true },
    customer: {
      name: { type: String, required: true, trim: true },
      email: { type: String, trim: true, lowercase: true },
      address: { type: String, trim: true },
      gstin: { type: String, trim: true, uppercase: true },
    },
    items: { type: [InvoiceItemSchema], required: true, validate: (v: unknown[]) => v.length > 0 },
    subtotalPaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    amountPaidPaise: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "INR", enum: ["INR"] },
    status: { type: String, enum: ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "CANCELLED"], default: "ISSUED", index: true },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date },
    notes: { type: String, maxlength: 2000 },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);
InvoiceSchema.index({ organizationId: 1, invoiceNumber: 1 }, { unique: true });

const PaymentSchema = new Schema(
  {
    organizationId: { type: String, required: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "INR", enum: ["INR"] },
    method: { type: String, enum: ["UPI", "CARD", "BANK_TRANSFER", "CASH", "DEMO"], required: true },
    status: { type: String, enum: ["PENDING", "SUCCESS", "FAILED"], default: "PENDING", index: true },
    provider: { type: String, default: "DEMO" },
    providerReference: { type: String },
    idempotencyKey: { type: String },
    createdBy: { type: String, required: true },
    confirmedAt: { type: Date },
  },
  { timestamps: true }
);
PaymentSchema.index({ organizationId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

export function getBillingModels(connection: Connection): {
  Invoice: Model<any>;
  Payment: Model<any>;
} {
  const Invoice = (connection.models.Invoice as Model<any>) ||
    connection.model("Invoice", InvoiceSchema);
  const Payment = (connection.models.Payment as Model<any>) ||
    connection.model("Payment", PaymentSchema);
  return { Invoice, Payment };
}
