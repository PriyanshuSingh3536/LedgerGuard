
import type { ClientSession, Connection } from "mongoose";

import { getTenantConnection } from "../../config/database.js";
import { emitToTenant } from "../../config/socket.js";

import {
  acquireIdempotencyKey,
  completeIdempotencyKey,
  recoverCompletedIdempotencyKey,
  releaseIdempotencyKey,
} from "../idempotency/idempotency.service.js";

import {
  acquireLock,
  extendLock,
  releaseLock,
} from "../locking/locking.service.js";

import { getLedgerModels } from "./ledger.model.js";

import type {
  CreateLedgerTransactionInput,
  LedgerEntry,
} from "./ledger.types.js";

// Validate ledger transaction input.
function validateLedgerInput(
  input: CreateLedgerTransactionInput
): void {
  if (!input.eventId?.trim()) {
    throw new Error("Event ID is required");
  }

  if (!input.transactionId?.trim()) {
    throw new Error("Transaction ID is required");
  }

  if (!/^[A-Z]{3}$/i.test(input.currency)) {
    throw new Error("A valid three-letter currency code is required");
  }

  if (!Array.isArray(input.entries) || input.entries.length < 2) {
    throw new Error("At least two ledger entries are required");
  }

  for (const entry of input.entries) {
    if (!entry.accountId?.trim()) {
      throw new Error("Account ID is required");
    }

    if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) {
      throw new Error("Entry amount must be a positive safe integer");
    }

    if (entry.side !== "debit" && entry.side !== "credit") {
      throw new Error("Invalid ledger entry side");
    }
  }

  const totalDebits = input.entries
    .filter((entry) => entry.side === "debit")
    .reduce((total, entry) => total + entry.amount, 0);

  const totalCredits = input.entries
    .filter((entry) => entry.side === "credit")
    .reduce((total, entry) => total + entry.amount, 0);

  if (
    !Number.isSafeInteger(totalDebits) ||
    !Number.isSafeInteger(totalCredits)
  ) {
    throw new Error("Ledger totals exceed the safe integer range");
  }

  if (totalDebits === 0 || totalCredits === 0) {
    throw new Error("A transaction must contain debit and credit entries");
  }

  if (totalDebits !== totalCredits) {
    throw new Error("Total debits and credits must be equal");
  }
}

// Post ledger records using an existing MongoDB session.
// The caller owns the transaction and session lifecycle.
export async function postLedgerTransactionInSession(
  connection: Connection,
  session: ClientSession,
  input: CreateLedgerTransactionInput
) {
  validateLedgerInput(input);

  const {
    LedgerTransactionModel,
    LedgerEntryModel,
  } = getLedgerModels(connection);

  // Check whether this event or transaction was already posted.
  const [existingByEvent, existingByTransaction] = await Promise.all([
    LedgerTransactionModel.findOne({
      eventId: input.eventId,
    }).session(session),

    LedgerTransactionModel.findOne({
      transactionId: input.transactionId,
    }).session(session),
  ]);

  if (
    existingByEvent &&
    existingByEvent.transactionId !== input.transactionId
  ) {
    throw new Error(
      "Event ID is already associated with a different transaction"
    );
  }

  if (
    existingByTransaction &&
    existingByTransaction.eventId !== input.eventId
  ) {
    throw new Error(
      "Transaction ID is already associated with a different event"
    );
  }

  if (existingByEvent || existingByTransaction) {
    if (
      existingByEvent &&
      existingByTransaction &&
      String(existingByEvent._id) !== String(existingByTransaction._id)
    ) {
      throw new Error(
        "Event ID and transaction ID belong to different transactions"
      );
    }

    return {
      transaction: existingByEvent ?? existingByTransaction,
      duplicate: true,
    };
  }

  // Create the main ledger transaction.
  const [transaction] = await LedgerTransactionModel.create(
    [
      {
        eventId: input.eventId.trim(),
        transactionId: input.transactionId.trim(),
        currency: input.currency.toUpperCase(),
        description: input.description,
      },
    ],
    { session }
  );

  // Create all debit and credit entries.
  const entries: LedgerEntry[] = input.entries.map((entry) => ({
    transactionId: input.transactionId.trim(),
    accountId: entry.accountId.trim(),
    side: entry.side,
    amount: entry.amount,
  }));

  await LedgerEntryModel.insertMany(entries, { session });

  return {
    transaction,
    duplicate: false,
  };
}

// Maintain the distributed lock while a transaction is running.
function startLockHeartbeat(
  organizationId: string,
  transactionId: string,
  lockToken: string
) {
  const HEARTBEAT_INTERVAL_MS = 10_000;

  let stopped = false;
  let lockLost = false;
  let renewalInProgress = false;

  const timer = setInterval(async () => {
    if (stopped || renewalInProgress || lockLost) {
      return;
    }

    renewalInProgress = true;

    try {
      const extended = await extendLock(
        organizationId,
        transactionId,
        lockToken
      );

      if (!extended) {
        lockLost = true;
      }
    } catch {
      lockLost = true;
    } finally {
      renewalInProgress = false;
    }
  }, HEARTBEAT_INTERVAL_MS);

  return {
    assertLockActive() {
      if (lockLost) {
        throw new Error(
          "Distributed lock was lost during transaction"
        );
      }
    },

    async stop() {
      stopped = true;
      clearInterval(timer);

      // Wait for an already-running renewal to finish.
      while (renewalInProgress) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    },
  };
}

// Create a ledger transaction atomically for a tenant.
export async function createLedgerTransactionWithResult(
  organizationId: string,
  input: CreateLedgerTransactionInput
) {
  validateLedgerInput(input);

  const connection: Connection =
    await getTenantConnection(organizationId);

  const {
    LedgerTransactionModel,
    LedgerEntryModel,
  } = getLedgerModels(connection);

  // Find and verify an existing transaction.
  const findExistingTransaction = async () => {
    const existingTransaction = await LedgerTransactionModel.findOne({
      eventId: input.eventId,
    });

    if (
      existingTransaction &&
      existingTransaction.transactionId !== input.transactionId
    ) {
      throw new Error(
        "Event ID is already associated with a different transaction"
      );
    }

    return existingTransaction;
  };

  // Acquire an idempotency key.
  const idempotencyResult = await acquireIdempotencyKey(
    organizationId,
    input.eventId
  );

  // Return an existing transaction if already completed.
  if (idempotencyResult.status === "completed") {
    const existingTransaction = await findExistingTransaction();

    if (!existingTransaction) {
      throw new Error(
        "Idempotency state is completed but transaction was not found"
      );
    }

    return { transaction: existingTransaction, duplicate: true };
  }

  // Recover a transaction committed before Redis completion.
  if (idempotencyResult.status === "processing") {
    const existingTransaction = await findExistingTransaction();

    if (existingTransaction) {
      await recoverCompletedIdempotencyKey(
        organizationId,
        input.eventId
      );

      return { transaction: existingTransaction, duplicate: true };
    }

    throw new Error("This event is already being processed");
  }

  // Check MongoDB even when a new Redis key was acquired.
  // This handles retries after an idempotency key expires.
  let existingTransaction;

  try {
    existingTransaction = await findExistingTransaction();
  } catch (error) {
    try {
      await releaseIdempotencyKey(
        organizationId,
        input.eventId,
        idempotencyResult.token
      );
    } catch {
      // Preserve the original MongoDB error.
    }

    throw error;
  }

  if (existingTransaction) {
    await completeIdempotencyKey(
      organizationId,
      input.eventId,
      idempotencyResult.token
    );

    return { transaction: existingTransaction, duplicate: true };
  }

  // Acquire a distributed lock.
  let lockResult;

  try {
    lockResult = await acquireLock(
      organizationId,
      input.transactionId
    );
  } catch (error) {
    try {
      await releaseIdempotencyKey(
        organizationId,
        input.eventId,
        idempotencyResult.token
      );
    } catch {
      // Preserve the original lock acquisition error.
    }

    throw error;
  }

  if (!lockResult.acquired) {
    try {
      await releaseIdempotencyKey(
        organizationId,
        input.eventId,
        idempotencyResult.token
      );
    } catch {
      // Preserve the original lock conflict error.
    }

    throw new Error(
      "Another request is already processing this transaction"
    );
  }

    // Start heartbeat to keep the distributed lock alive.
  const heartbeat = startLockHeartbeat(
    organizationId,
    input.transactionId,
    lockResult.token
  );

  let session:
    | Awaited<ReturnType<Connection["startSession"]>>
    | undefined;

  let transactionCommitted = false;

  try {
    session = await connection.startSession();

    // Store the created document outside the transaction callback.
    type CreatedLedgerTransaction = InstanceType<
      typeof LedgerTransactionModel
    >;

    const transactionResult: {
      value: CreatedLedgerTransaction | undefined;
    } = {
      value: undefined,
    };

    // Save transaction and entries atomically.
    await session.withTransaction(async () => {
      // Stop processing if the Redis lock has been lost.
      heartbeat.assertLockActive();

      const [transaction] = await LedgerTransactionModel.create(
        [
          {
            eventId: input.eventId,
            transactionId: input.transactionId,
            currency: input.currency.toUpperCase(),
            description: input.description,
          },
        ],
        { session }
      );

      transactionResult.value = transaction;

      const entries: LedgerEntry[] = input.entries.map((entry) => ({
        transactionId: input.transactionId,
        accountId: entry.accountId,
        side: entry.side,
        amount: entry.amount,
      }));

      await LedgerEntryModel.insertMany(entries, { session });

      // Verify lock ownership before completing the transaction.
      heartbeat.assertLockActive();
    });

    transactionCommitted = true;

    // Read the transaction created inside the callback.
    const committedTransaction = transactionResult.value;

    if (!committedTransaction) {
      throw new Error("Ledger transaction was not created");
    }

    // Mark the event as completed in Redis.
    await completeIdempotencyKey(
      organizationId,
      input.eventId,
      idempotencyResult.token
    );

    // Calculate total debit amount.
    const totalDebit = input.entries
      .filter((entry) => entry.side === "debit")
      .reduce((total, entry) => total + entry.amount, 0);

    // Emit real-time events only for newly committed transactions.
    const createdAt = committedTransaction.createdAt;

    if (createdAt) {
      try {
        emitToTenant(organizationId, "transaction:update", {
          transactionId: committedTransaction.transactionId,
          currency: committedTransaction.currency,
          amount: totalDebit,
          status: "success",
          createdAt: createdAt.toISOString(),
        });

        // The current dashboard usage chart displays INR metrics.
        if (committedTransaction.currency === "INR") {
          emitToTenant(organizationId, "usage:update", {
            date: createdAt.toISOString().slice(0, 10),
            transactions: 1,
            amount: totalDebit,
          });
        }
      } catch (socketError) {
        console.error(
          "Failed to emit real-time ledger events:",
          socketError
        );
      }
    }

    return { transaction: committedTransaction, duplicate: false };
  } catch (error) {
    // Release the idempotency claim only if MongoDB
    // has not committed the transaction.
    if (!transactionCommitted) {
      try {
        await releaseIdempotencyKey(
          organizationId,
          input.eventId,
          idempotencyResult.token
        );
      } catch {
        // Preserve the original transaction error.
      }
    }

    throw error;
  } finally {
    // Stop heartbeat before releasing the distributed lock.
    await heartbeat.stop();

    try {
      if (session) {
        await session.endSession();
      }
    } finally {
      // Always attempt to release the distributed lock.
      try {
        await releaseLock(
          organizationId,
          input.transactionId,
          lockResult.token
        );
      } catch {
        // The lock will expire automatically after its TTL.
      }
    }
  }
}

// Backward-compatible service function: returns the transaction document.
export async function createLedgerTransaction(
  organizationId: string,
  input: CreateLedgerTransactionInput
) {
  const result = await createLedgerTransactionWithResult(
    organizationId,
    input
  );

  return result.transaction;
}
// Retrieve paginated ledger transactions for a tenant.
export async function getLedgerTransactions(
  organizationId: string,
  page: number,
  limit: number
) {
  const connection = await getTenantConnection(organizationId);

  const {
    LedgerTransactionModel,
    LedgerEntryModel,
  } = getLedgerModels(connection);

  const skip = (page - 1) * limit;

  // Retrieve transactions and total count.
  const [transactions, totalRecords] = await Promise.all([
    LedgerTransactionModel.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    LedgerTransactionModel.countDocuments(),
  ]);

  // Retrieve entries belonging to these transactions.
  const transactionIds = transactions.map(
    (transaction) => transaction.transactionId
  );

  const entries = transactionIds.length
    ? await LedgerEntryModel.find({
        transactionId: { $in: transactionIds },
      }).lean()
    : [];

  // Group entries by transaction ID.
  const entriesByTransaction = new Map<string, typeof entries>();

  for (const entry of entries) {
    const existingEntries =
      entriesByTransaction.get(entry.transactionId) ?? [];

    existingEntries.push(entry);

    entriesByTransaction.set(entry.transactionId, existingEntries);
  }

  // Attach entries to their respective transactions.
  const data = transactions.map((transaction) => ({
    ...transaction,
    entries:
      entriesByTransaction.get(transaction.transactionId) ?? [],
  }));

  return {
    transactions: data,
    pagination: {
      currentPage: page,
      pageSize: limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
    },
  };
}
