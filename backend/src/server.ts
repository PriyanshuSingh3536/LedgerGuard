
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServer } from "node:http";

import { env } from "./config/env.js";
import { initializeSocket, closeSocket } from "./config/socket.js";

import authRoutes from "./modules/auth/auth.routes.js";
import tenantRoutes from "./modules/tenant/tenant.routes.js";
import ledgerRoutes from "./modules/ledger/ledger.routes.js";
import analyticsRoutes from "./modules/analytics/analytics.routes.js";
import billingRoutes from "./modules/billing/billing.routes.js";
import { traceRequests } from "./middleware/trace.middleware.js";
import accountRoutes from "./modules/ledger/account.routes.js";

import {
  connectRedis,
  disconnectRedis,
} from "./config/redis.js";

import {
  connectCentralDatabase,
  disconnectCentralDatabase,
} from "./config/central-database.js";
import { closeAllTenantConnections } from "./config/database.js";

const app = express();

// Security and request middleware
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN ?? "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Trace-Id"],
  })
);
app.use(traceRequests);
app.use(express.json());

// Health check API
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "LedgerGuard API",
    environment: env.NODE_ENV,
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/ledger", ledgerRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/billing", billingRoutes);

// Create HTTP server and attach Socket.io
const server = createServer(app);

initializeSocket(server);

// Start server after database and Redis connections
async function startServer(): Promise<void> {
  try {
    await connectCentralDatabase();
    console.log("Central database connected successfully");

    await connectRedis();

    server.listen(env.PORT, () => {
      console.log(`LedgerGuard server running on port ${env.PORT}`);
      console.log("Socket.io server initialized successfully");
    });

    // Graceful shutdown
    let shuttingDown = false;

    const shutdown = async (signal: string): Promise<void> => {
      if (shuttingDown) return;
      shuttingDown = true;

      console.log(`${signal} received. Shutting down server...`);

      try {
        await closeSocket();
        console.log("Socket.io and HTTP server closed successfully");

        await closeAllTenantConnections();
        console.log("All tenant database connections closed successfully");

        await disconnectRedis();
        console.log("Redis connection closed successfully");

        await disconnectCentralDatabase();
        console.log("Central database connection closed successfully");
      } catch (error) {
        console.error("Server shutdown error:", error);
        process.exitCode = 1;
      }
    };

    process.once("SIGINT", () => void shutdown("SIGINT"));
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start LedgerGuard server:", error);

    try {
      await closeSocket();
      await disconnectRedis();
      await disconnectCentralDatabase();
    } catch (cleanupError) {
      console.error("Startup cleanup error:", cleanupError);
    }

    process.exitCode = 1;
  }
}

void startServer();
