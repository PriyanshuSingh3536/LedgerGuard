
import { Schema } from "mongoose";

import type { Payment } from "./billing.types.js";

export const paymentSchema = new Schema<Payment>(
  {
    invoiceId: {
      type: String,
      required: true,
      trim: true,
    },
    paymentId: {
      type: String,
      required: true,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Payment amount must be a safe integer",
      },
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      match: /^[A-Z]{3}$/,
    },
    method: {
      type: String,
      enum: ["cash", "bank_transfer", "cheque", "other"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "successful", "failed"],
      required: true,
      default: "pending",
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    paidAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Prevent duplicate payment IDs within a tenant.
paymentSchema.index(
  { paymentId: 1 },
  { unique: true }
);

// Prevent duplicate payment requests.
paymentSchema.index(
  { idempotencyKey: 1 },
  { unique: true }
);

// Retrieve payments belonging to an invoice.
paymentSchema.index({ invoiceId: 1, createdAt: -1 });

// Retrieve payments by status.
paymentSchema.index({ status: 1, createdAt: -1 });
