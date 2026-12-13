import { z } from "zod";

const itemSchema = z.object({
  description: z.string().trim().min(1).max(250),
  quantity: z.number().positive().max(100000),
  unitPrice: z.number().nonnegative().max(100000000),
  taxRate: z.number().min(0).max(100).default(0),
});

const customerSchema = z.object({
  name: z.string().trim().min(1).max(150),
  email: z.string().email().optional(),
  address: z.string().max(500).optional(),
  gstin: z.string().max(20).optional(),
});

export const createInvoiceSchema = z.object({
  customer: customerSchema,
  items: z.array(itemSchema).min(1).max(100),
  discount: z.number().nonnegative().default(0),
  currency: z.literal("INR").default("INR"),
  dueDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  notes: z.string().max(2000).optional(),
});

export const updateInvoiceSchema = z.object({
  customer: customerSchema.optional(),
  items: z.array(itemSchema).min(1).max(100).optional(),
  discount: z.number().nonnegative().optional(),
  dueDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  notes: z.string().max(2000).optional(),
});

export const createPaymentSchema = z.object({
  method: z.enum(["UPI", "CARD", "BANK_TRANSFER", "CASH", "DEMO"]).default("DEMO"),
});

export const confirmPaymentSchema = z.object({
  outcome: z.enum(["SUCCESS", "FAILED"]),
});
