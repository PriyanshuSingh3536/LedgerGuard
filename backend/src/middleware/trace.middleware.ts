
import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

// Attach trace ID to Express requests.
declare global {
  namespace Express {
    interface Request {
      traceId?: string;
    }
  }
}

// Generate a unique trace ID and log the completed request.
export const traceRequests: RequestHandler = (req, res, next) => {
  const traceId = randomUUID();
  const startTime = process.hrtime.bigint();

  req.traceId = traceId;

  // Return the trace ID to the API client.
  res.setHeader("X-Trace-Id", traceId);

  // Log request details after the response completes.
  res.on("finish", () => {
    const endTime = process.hrtime.bigint();

    const durationMs =
      Number(endTime - startTime) / 1_000_000;

    const traceLog = {
      timestamp: new Date().toISOString(),
      level: res.statusCode >= 500 ? "error" : "info",
      message: "HTTP request completed",
      traceId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      organizationId: req.auth?.organizationId ?? null,
    };

    console.log(JSON.stringify(traceLog));
  });

  next();
};
