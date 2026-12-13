import type { Request } from "express";
import type { Connection } from "mongoose";

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: string;
}

export interface BillingRequest extends Request {
  auth?: AuthContext;
  tenantDb?: Connection;
}
