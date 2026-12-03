
import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";

import { verifyToken } from "../modules/auth/jwt.service.js";

let io: Server | null = null;
import { env } from "./env.js";

export interface TransactionUpdate {
  transactionId: string;
  currency: string;
  amount: number;
  status: "success";
  createdAt: string;
}

export interface UsageUpdate {
  date: string;
  transactions: number;
  amount: number;
}

export function initializeSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
  origin: env.CORS_ORIGIN ?? "http://localhost:5173",
  methods: ["GET", "POST"],
},
  });

  // Authenticate every socket connection using the existing JWT.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string" || !token) {
      return next(new Error("Authentication required"));
    }

    try {
      const payload = verifyToken(token);

      socket.data.organizationId = payload.organizationId;
      next();
    } catch {
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const organizationId = socket.data.organizationId as string;

    // Join only the organization identified by the verified JWT.
    socket.join(`tenant:${organizationId}`);

    console.log(`Authenticated socket connected for tenant: ${organizationId}`);
  });

  return io;
}

// Send events only to sockets belonging to the specified tenant.
export function emitToTenant(
  organizationId: string,
  event: "transaction:update",
  payload: TransactionUpdate
): void;

export function emitToTenant(
  organizationId: string,
  event: "usage:update",
  payload: UsageUpdate
): void;

export function emitToTenant(
  organizationId: string,
  event: "transaction:update" | "usage:update",
  payload: TransactionUpdate | UsageUpdate
): void {
  if (!io) {
    console.warn("[Socket.IO] Server not initialized. Event skipped:", event);
    return;
  }

  const room = `tenant:${organizationId}`;
  const roomSize = io.sockets.adapter.rooms.get(room)?.size ?? 0;

  console.log("[Socket.IO] Emitting event:", {
    event,
    room,
    connectedSockets: roomSize,
    transactionId:
      "transactionId" in payload ? payload.transactionId : undefined,
  });

  io.to(room).emit(event, payload);
}

export function closeSocket(): Promise<void> {
  return new Promise((resolve) => {
    if (!io) {
      resolve();
      return;
    }

    io.close(() => {
      io = null;
      resolve();
    });
  });
}
