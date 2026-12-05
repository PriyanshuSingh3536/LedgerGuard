
import { Schema } from "mongoose";

import type { Invoice } from "./billing.types.js";

const invoiceLineItemSchema = new Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Quantity must be a safe integer",
      },
    },
    unitAmount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Unit amount must be a safe integer",
      },
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Line item amount must be a safe integer",
      },
    },
  },
  {
    _id: false,
    versionKey: false,
  }
);

export const invoiceSchema = new Schema<Invoice>(
  {
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },
    customerId: {
      type: String,
      required: true,
      trim: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    customerEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      match: /^[A-Z]{3}$/,
    },
    lineItems: {
      type: [invoiceLineItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Invoice must contain at least one line item",
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    taxAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    discountAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
    },
    amountPaid: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    balanceDue: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: [
        "draft",
        "issued",
        "partially_paid",
        "paid",
        "overdue",
        "cancelled",
      ],
      required: true,
      default: "draft",
    },
    issueDate: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Invoice numbers must be unique within each tenant.
invoiceSchema.index(
  { invoiceNumber: 1 },
  { unique: true }
);

// Retrieve invoices belonging to a customer.
invoiceSchema.index({ customerId: 1, createdAt: -1 });

// Retrieve invoices by status.
invoiceSchema.index({ status: 1, dueDate: 1 });
