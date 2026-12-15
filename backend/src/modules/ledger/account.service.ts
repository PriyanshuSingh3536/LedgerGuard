
import type { Connection } from "mongoose";

import { getAccountModel } from "./account.model.js";

const DEFAULT_ACCOUNTS = [
  {
    accountId: "CASH",
    accountName: "Cash",
    accountType: "asset",
    isSystem: true,
    isActive: true,
  },
  {
    accountId: "BANK",
    accountName: "Bank",
    accountType: "asset",
    isSystem: true,
    isActive: true,
  },
  {
    accountId: "ACCOUNTS_RECEIVABLE",
    accountName: "Accounts Receivable",
    accountType: "asset",
    isSystem: true,
    isActive: true,
  },
  {
    accountId: "SALES_REVENUE",
    accountName: "Sales Revenue",
    accountType: "income",
    isSystem: true,
    isActive: true,
  },
  {
    accountId: "TAX_PAYABLE",
    accountName: "Tax Payable",
    accountType: "liability",
    isSystem: true,
    isActive: true,
  },
] as const;

// Create default accounts without overwriting existing accounts.
export async function initializeDefaultAccounts(
  connection: Connection
): Promise<void> {
  const AccountModel = getAccountModel(connection);

  await AccountModel.createIndexes();

  await AccountModel.bulkWrite(
    DEFAULT_ACCOUNTS.map((account) => ({
      updateOne: {
        filter: { accountId: account.accountId },
        update: {
          $setOnInsert: account,
        },
        upsert: true,
      },
    })),
    { ordered: true }
  );
}

// Retrieve active accounts for the supplied tenant.
export async function getActiveAccounts(
  connection: Connection
) {
  const AccountModel = getAccountModel(connection);

  return AccountModel.find({
    isActive: true,
  })
    .sort({ accountType: 1, accountId: 1 })
    .lean();
}
