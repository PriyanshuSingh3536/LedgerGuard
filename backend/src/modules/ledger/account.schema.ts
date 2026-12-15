
import { Schema } from "mongoose";

import type { Account } from "./account.types.js";

export const accountSchema = new Schema<Account>(
  {
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    accountName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    accountType: {
      type: String,
      enum: ["asset", "liability", "equity", "income", "expense"],
      required: true,
    },
    isSystem: {
      type: Boolean,
      required: true,
      default: false,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Account IDs must be unique within each tenant.
accountSchema.index(
  { accountId: 1 },
  { unique: true }
);

// Retrieve accounts by type.
accountSchema.index({ accountType: 1, isActive: 1 });
