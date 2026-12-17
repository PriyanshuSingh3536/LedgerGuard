
import {
  getTenantConnection,
  closeTenantConnection,
} from "../src/config/database.js";

import { getAccountModel } from "../src/modules/ledger/account.model.js";
import { initializeDefaultAccounts } from "../src/modules/ledger/account.service.js";

const organizationId = "ledgerguard-accounts-integration-test";

const expectedAccountIds = [
  "CASH",
  "BANK",
  "ACCOUNTS_RECEIVABLE",
  "SALES_REVENUE",
];

async function verifyDefaultAccounts(): Promise<void> {
  const connection = await getTenantConnection(organizationId);

  try {
    const AccountModel = getAccountModel(connection);

    // Initialize accounts twice to verify idempotency.
    await initializeDefaultAccounts(connection);
    await initializeDefaultAccounts(connection);

    const accounts = await AccountModel.find({})
      .sort({ accountId: 1 })
      .lean();

    console.log("Tenant database:", connection.name);
    console.log("\nDefault accounts:");

    for (const account of accounts) {
      console.log({
        accountId: account.accountId,
        accountName: account.accountName,
        accountType: account.accountType,
        isSystem: account.isSystem,
        isActive: account.isActive,
      });
    }

    if (accounts.length !== expectedAccountIds.length) {
      throw new Error(
        `Expected ${expectedAccountIds.length} accounts, found ${accounts.length}`
      );
    }

    for (const accountId of expectedAccountIds) {
      if (!accounts.some((account) => account.accountId === accountId)) {
        throw new Error(`Missing default account: ${accountId}`);
      }
    }

    console.log("\nPASS: All four default accounts exist");
    console.log("PASS: Repeated initialization created no duplicates");

    const indexes = await AccountModel.collection.indexes();

    const uniqueAccountIdIndex = indexes.find(
      (index) =>
        index.key.accountId === 1 &&
        index.unique === true
    );

    if (!uniqueAccountIdIndex) {
      throw new Error("Unique accountId index is missing");
    }

    console.log("PASS: Unique accountId index exists");
  } finally {
    await closeTenantConnection(organizationId);
  }
}

verifyDefaultAccounts().catch((error: unknown) => {
  console.error(
    "Account integration test failed:",
    error instanceof Error ? error.message : error
  );

  process.exitCode = 1;
});
