
import { Router } from "express";

import { authenticateToken } from "../../middleware/auth.middleware.js";
import { resolveTenant } from "../../middleware/tenant.middleware.js";
import { attachTenantDatabase } from "../../middleware/tenant-db.middleware.js";

import { getUsageAnalytics } from "./analytics.service.js";

const router = Router();

router.use(
  authenticateToken,
  resolveTenant,
  attachTenantDatabase
);

router.get("/usage", async (req, res) => {
  const organizationId = req.tenantId;

  if (!organizationId) {
    res.status(403).json({
      success: false,
      message: "Tenant context is required",
    });
    return;
  }

  const fromParam = req.query.from;
  const toParam = req.query.to;

  if (
    typeof fromParam !== "string" ||
    typeof toParam !== "string" ||
    !fromParam.trim() ||
    !toParam.trim()
  ) {
    res.status(400).json({
      success: false,
      message: "Both from and to date parameters are required",
    });
    return;
  }

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/;

  const from = new Date(
    isDateOnly.test(fromParam)
      ? `${fromParam}T00:00:00.000Z`
      : fromParam
  );

  const to = new Date(
    isDateOnly.test(toParam)
      ? `${toParam}T23:59:59.999Z`
      : toParam
  );

  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from > to
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid analytics date range",
    });
    return;
  }

  try {
    const analytics = await getUsageAnalytics(
      organizationId,
      from,
      to
    );

    res.status(200).json({
      success: true,
      message: "Usage analytics retrieved successfully",
      data: analytics,
    });
  } catch (error) {
    console.error("Usage analytics error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve usage analytics",
    });
  }
});

export default router;
