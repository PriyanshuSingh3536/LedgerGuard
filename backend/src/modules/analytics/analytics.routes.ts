
import { Router } from "express";

import { authenticateToken } from "../../middleware/auth.middleware.js";
import { resolveTenant } from "../../middleware/tenant.middleware.js";
import { attachTenantDatabase } from "../../middleware/tenant-db.middleware.js";

import { getUsageAnalytics } from "./analytics.service.js";
function parseAnalyticsDate(
  value: string,
  endOfDay = false
): Date | null {
  const dateOnlyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
  const match = value.match(dateOnlyPattern);

  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    if (endOfDay) {
      date.setUTCHours(23, 59, 59, 999);
    }

    return date;
  }

  const date = new Date(value);

  return Number.isFinite(date.getTime()) ? date : null;
}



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

  const from = parseAnalyticsDate(fromParam);
  const to = parseAnalyticsDate(toParam, true);

  if (!from || !to || from > to) {
   res.status(400).json({
    success: false,
    message: "Invalid analytics date range",
    traceId: req.traceId,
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
