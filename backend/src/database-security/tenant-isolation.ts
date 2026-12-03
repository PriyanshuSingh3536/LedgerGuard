
import type { RequestHandler } from "express";

// Verify that the authenticated user and request tenant match.
export const verifyTenantIsolation: RequestHandler = (
  req,
  res,
  next
) => {
  // Authentication and tenant context must exist.
  if (!req.auth || !req.tenantId) {
    res.status(401).json({
      success: false,
      message: "Authentication and tenant context required",
    });
    return;
  }

  // Get the organization ID from the verified JWT payload.
  const authenticatedOrganizationId = req.auth.organizationId;

  // Ensure the authenticated organization ID is valid.
  if (
    typeof authenticatedOrganizationId !== "string" ||
    authenticatedOrganizationId.trim().length === 0
  ) {
    res.status(403).json({
      success: false,
      message: "Valid authenticated organization context is required",
    });
    return;
  }

  // Ensure resolved tenant matches the authenticated organization.
  if (authenticatedOrganizationId !== req.tenantId) {
    res.status(403).json({
      success: false,
      message: "Authenticated tenant context mismatch",
    });
    return;
  }

  // Get the tenant ID from the requested resource.
  const resourceTenantId = req.params.organizationId;

  // Reject missing or invalid resource organization IDs.
  if (
    typeof resourceTenantId !== "string" ||
    resourceTenantId.trim().length === 0
  ) {
    res.status(400).json({
      success: false,
      message: "Valid resource organization ID is required",
    });
    return;
  }

  // Prevent cross-tenant access.
  if (resourceTenantId !== authenticatedOrganizationId) {
    res.status(403).json({
      success: false,
      message: "Cross-tenant access denied",
    });
    return;
  }

  next();
};
