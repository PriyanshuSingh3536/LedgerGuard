import type { NextFunction, Response } from "express";
import type { BillingRequest } from "../types/billing-request.js";

export function requireBillingContext(req: BillingRequest, res: Response, next: NextFunction) {
  if (!req.auth?.userId || !req.auth?.organizationId) {
    res.status(401).json({ success: false, message: "Authenticated user context is required" });
    return;
  }
  if (!req.tenantDb || req.tenantDb.readyState !== 1) {
    res.status(503).json({ success: false, message: "Tenant database connection is not ready" });
    return;
  }
  next();
}
