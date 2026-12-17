
import type { Connection, Model } from "mongoose";

import { getTenantModel } from "../../config/tenant-model.js";

import { accountSchema } from "./account.schema.js";

import type { Account } from "./account.types.js";

// Register the Account model on the supplied tenant connection.
export function getAccountModel(
  connection: Connection
): Model<Account> {
  return getTenantModel<Account>(
    connection,
    "Account",
    accountSchema
  );
}
