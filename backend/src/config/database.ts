
import mongoose, { type Connection } from "mongoose";
import { createHash } from "node:crypto";

import { env } from "./env.js";

// Store active tenant connection promises.
const tenantConnections = new Map<string, Promise<Connection>>();

// Generate a safe and deterministic database name.
export function getTenantDatabaseName(
  organizationId: string
): string {
  const normalizedId = organizationId.trim();

  if (!normalizedId) {
    throw new Error("Organization ID is required");
  }

  const tenantHash = createHash("sha256")
    .update(normalizedId)
    .digest("hex")
    .slice(0, 24);

  return `${env.MONGODB_DB_PREFIX}_tenant_${tenantHash}`;
}

// Get or create a tenant-specific database connection.
export async function getTenantConnection(
  organizationId: string
): Promise<Connection> {
  const databaseName = getTenantDatabaseName(organizationId);

  const existingConnection = tenantConnections.get(databaseName);

  if (existingConnection) {
    const connection = await existingConnection;

    // Reuse only an active connection.
    if (connection.readyState === 1) {
      return connection;
    }

    // Another request may have already replaced this connection.
    if (tenantConnections.get(databaseName) !== existingConnection) {
      return getTenantConnection(organizationId);
    }

    // Remove stale or disconnected connection.
    tenantConnections.delete(databaseName);
  }

  const connection = mongoose.createConnection(env.MONGODB_URI, {
    dbName: databaseName,
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
  });

  const connectionPromise = connection.asPromise().catch(
    async (error: unknown) => {
      // Remove only this failed connection entry.
      if (tenantConnections.get(databaseName) === connectionPromise) {
        tenantConnections.delete(databaseName);
      }

      // Clean up the failed connection.
      await connection.close().catch(() => undefined);

      throw error;
    }
  );

  tenantConnections.set(databaseName, connectionPromise);

  return connectionPromise;
}

// Close a specific tenant connection.
export async function closeTenantConnection(
  organizationId: string
): Promise<void> {
  const databaseName = getTenantDatabaseName(organizationId);
  const connectionPromise = tenantConnections.get(databaseName);

  if (!connectionPromise) {
    return;
  }

  tenantConnections.delete(databaseName);

  const connection = await connectionPromise;
  await connection.close();
}
// Close all active tenant database connections during shutdown.
export async function closeAllTenantConnections(): Promise<void> {
  const connections = [...tenantConnections.values()];

  // Prevent new requests from reusing connections being closed.
  tenantConnections.clear();

  const results = await Promise.allSettled(
    connections.map(async (connectionPromise) => {
      const connection = await connectionPromise;
      await connection.close();
    })
  );

  const failed = results.find(
    (result) => result.status === "rejected"
  );

  if (failed?.status === "rejected") {
    throw failed.reason;
  }
}