
export type AccountType =
  | "asset"
  | "liability"
  | "equity"
  | "income"
  | "expense";

// Represents an account in the tenant's chart of accounts.
export interface Account {
  accountId: string;
  accountName: string;
  accountType: AccountType;
  isSystem: boolean;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
