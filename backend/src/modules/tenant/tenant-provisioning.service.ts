
import type { Connection } from "mongoose";

import {
  getTenantConnection,
  getTenantDatabaseName,
} from "../../config/database.js";

import { getLedgerModels } from "../ledger/ledger.model.js";
import { getAccountModel } from "../ledger/account.model.js";
import { initializeDefaultAccounts } from "../ledger/account.service.js";

// Handle an already-existing MongoDB collection.
function isNamespaceExistsError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 48
  );
}

// Create a collection only if it does not already exist.
async function ensureCollectionExists(
  connection: Connection,
  collectionName: string
): Promise<void> {
  if (!connection.db) {
    throw new Error("Tenant database is unavailable");
  }

  const collectionExists = await connection.db
    .listCollections(
      { name: collectionName },
      { nameOnly: true }
    )
    .hasNext();

  if (collectionExists) {
    return;
  }

  try {
    await connection.createCollection(collectionName);
  } catch (error) {
    if (!isNamespaceExistsError(error)) {
      throw error;
    }
  }
}

// Provision the initial collections, indexes and accounts for a tenant.
export async function provisionTenantDatabase(
  organizationId: string
): Promise<{
  databaseName: string;
  connection: Connection;
}> {
  if (!organizationId.trim()) {
    throw new Error("Organization ID is required");
  }

  const connection = await getTenantConnection(organizationId);

  const {
    LedgerTransactionModel,
    LedgerEntryModel,
  } = getLedgerModels(connection);

  const AccountModel = getAccountModel(connection);

  // Create the initial tenant collections.
  await ensureCollectionExists(
    connection,
    LedgerTransactionModel.collection.collectionName
  );

  await ensureCollectionExists(
    connection,
    LedgerEntryModel.collection.collectionName
  );

  await ensureCollectionExists(
    connection,
    AccountModel.collection.collectionName
  );

  // Create ledger indexes.
  await LedgerTransactionModel.createIndexes();
  await LedgerEntryModel.createIndexes();

  // Initialize default chart of accounts.
  await initializeDefaultAccounts(connection);

  return {
    databaseName: getTenantDatabaseName(organizationId),
    connection,
  };
}
