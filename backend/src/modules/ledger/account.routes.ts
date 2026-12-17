
import { Router } from "express";

import { authenticateToken } from "../../middleware/auth.middleware.js";
import { resolveTenant } from "../../middleware/tenant.middleware.js";
import { attachTenantDatabase } from "../../middleware/tenant-db.middleware.js";

import { getActiveAccounts } from "./account.service.js";

const router = Router();

// Protect account endpoints with authentication and tenant isolation.
router.use(
  authenticateToken,
  resolveTenant,
  attachTenantDatabase
);

// Retrieve active accounts for the authenticated tenant.
router.get("/", async (req, res) => {
  const connection = req.tenantConnection;

  if (!req.tenantId || !connection) {
    res.status(403).json({
      success: false,
      message: "Tenant context is required",
      traceId: req.traceId,
    });
    return;
  }

  try {
    const accounts = await getActiveAccounts(connection);

    res.status(200).json({
      success: true,
      message: "Accounts retrieved successfully",
      data: {
        accounts,
      },
    });
  } catch (error) {
    console.error("Get accounts error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve accounts",
      traceId: req.traceId,
    });
  }
});

export default router;
