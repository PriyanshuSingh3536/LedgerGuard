
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { traceRequests } from "../src/middleware/trace.middleware.js";

async function runTests() {
  const app = express();
  const logs: string[] = [];

  const originalLog = console.log;

  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  };

  try {
    app.use(traceRequests);

    app.get("/success", (_req, res) => {
      res.status(200).json({ success: true });
    });

    app.get("/failure", (_req, res) => {
      res.status(500).json({ success: false });
    });

    // Test 1: Trace ID is returned in response header.
    const firstResponse = await request(app).get("/success");

    assert.equal(firstResponse.status, 200);

    const firstTraceId = firstResponse.headers["x-trace-id"];

    assert.ok(firstTraceId);
    assert.match(
      firstTraceId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    console.log("PASS: Trace ID is returned in response header");

    // Test 2: Each request receives a unique trace ID.
    const secondResponse = await request(app).get("/success");

    const secondTraceId = secondResponse.headers["x-trace-id"];

    assert.ok(secondTraceId);
    assert.notEqual(firstTraceId, secondTraceId);

    console.log("PASS: Each request receives a unique trace ID");

    // Test 3: Successful requests generate info logs.
    const successLog = logs
  .filter((line) => line.startsWith("{"))
  .map((line) => JSON.parse(line))
      .find(
        (entry) =>
          entry.traceId === firstTraceId &&
          entry.statusCode === 200,
      );

    assert.ok(successLog);
    assert.equal(successLog.level, "info");
    assert.equal(successLog.method, "GET");
    assert.equal(successLog.path, "/success");
    assert.equal(successLog.message, "HTTP request completed");
    assert.equal(typeof successLog.durationMs, "number");

    console.log("PASS: Successful request generates structured info log");

    // Test 4: Failed requests generate error logs.
    const failureResponse = await request(app).get("/failure");

    assert.equal(failureResponse.status, 500);

    const failureTraceId = failureResponse.headers["x-trace-id"];

    const failureLog = logs
  .filter((line) => line.startsWith("{"))
  .map((line) => JSON.parse(line))
      .find(
        (entry) =>
          entry.traceId === failureTraceId &&
          entry.statusCode === 500,
      );

    assert.ok(failureLog);
    assert.equal(failureLog.level, "error");
    assert.equal(failureLog.method, "GET");
    assert.equal(failureLog.path, "/failure");

    console.log("PASS: HTTP 500 generates structured error log");

    console.log("All trace middleware tests passed!");
  } finally {
    console.log = originalLog;
  }

  originalLog(...logs);
}

runTests().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
