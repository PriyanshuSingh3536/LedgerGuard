import { Router, type RequestHandler } from "express";
import * as controller from "../controllers/billing.controller.js";
import { requireBillingContext } from "../middleware/billing-context.js";

const router = Router();

// Express 4 does not automatically forward rejected async handlers to error middleware.
const asyncHandler = (handler: RequestHandler): RequestHandler =>
  (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

// Existing JWT authentication and tenant resolver must run before this router.
router.use(requireBillingContext);

router.post("/invoices", asyncHandler(controller.create));
router.get("/invoices", asyncHandler(controller.list));
router.get("/invoices/:invoiceId", asyncHandler(controller.get));
router.patch("/invoices/:invoiceId", asyncHandler(controller.update));
router.get("/invoices/:invoiceId/pdf", asyncHandler(controller.pdf));
router.post("/invoices/:invoiceId/payments", asyncHandler(controller.startPayment));
router.post("/payments/:paymentId/confirm", asyncHandler(controller.confirm));
router.get("/invoices/:invoiceId/payments", asyncHandler(controller.payments));

export default router;
