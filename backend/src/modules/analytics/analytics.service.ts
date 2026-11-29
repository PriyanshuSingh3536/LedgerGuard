
import type { PipelineStage } from "mongoose";

import { getTenantConnection } from "../../config/database.js";
import { getLedgerModels } from "../ledger/ledger.model.js";

// Retrieve historical usage analytics for one tenant.
export async function getUsageAnalytics(
  organizationId: string,
  from: Date,
  to: Date
) {
  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from > to
  ) {
    throw new Error("Invalid analytics date range");
  }

  // Connect only to the authenticated tenant's database.
  const connection = await getTenantConnection(organizationId);

  const {
    LedgerTransactionModel,
    LedgerEntryModel,
  } = getLedgerModels(connection);

  // Use the actual collection name registered by Mongoose.
  const entryCollection = LedgerEntryModel.collection.name;

  const pipeline: PipelineStage[] = [
    {
      $match: {
        createdAt: {
          $gte: from,
          $lte: to,
        },
      },
    },
    {
      $lookup: {
        from: entryCollection,
        localField: "transactionId",
        foreignField: "transactionId",
        as: "entries",
      },
    },
    {
      $addFields: {
        debitTotal: {
          $sum: {
            $map: {
              input: "$entries",
              as: "entry",
              in: {
                $cond: [
                  { $eq: ["$$entry.side", "debit"] },
                  "$$entry.amount",
                  0,
                ],
              },
            },
          },
        },
        creditTotal: {
          $sum: {
            $map: {
              input: "$entries",
              as: "entry",
              in: {
                $cond: [
                  { $eq: ["$$entry.side", "credit"] },
                  "$$entry.amount",
                  0,
                ],
              },
            },
          },
        },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalTransactions: { $sum: 1 },
              totalDebit: { $sum: "$debitTotal" },
              totalCredit: { $sum: "$creditTotal" },
            },
          },
          {
            $project: {
              _id: 0,
              totalTransactions: 1,
              totalDebit: 1,
              totalCredit: 1,
            },
          },
        ],

        currencyBreakdown: [
          {
            $group: {
              _id: "$currency",
              transactions: { $sum: 1 },
              totalDebit: { $sum: "$debitTotal" },
              totalCredit: { $sum: "$creditTotal" },
            },
          },
          {
            $project: {
              _id: 0,
              currency: "$_id",
              transactions: 1,
              totalDebit: 1,
              totalCredit: 1,
            },
          },
          { $sort: { currency: 1 } },
        ],

        dailyBreakdown: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              transactions: { $sum: 1 },
              totalDebit: { $sum: "$debitTotal" },
              totalCredit: { $sum: "$creditTotal" },
            },
          },
          {
            $project: {
              _id: 0,
              date: "$_id",
              transactions: 1,
              totalDebit: 1,
              totalCredit: 1,
            },
          },
          { $sort: { date: 1 } },
        ],
      },
    },
  ];

  const [result] = await LedgerTransactionModel.aggregate(pipeline);

  return {
    period: {
      from: from.toISOString(),
      to: to.toISOString(),
    },
    summary: result?.summary?.[0] ?? {
      totalTransactions: 0,
      totalDebit: 0,
      totalCredit: 0,
    },
    currencyBreakdown: result?.currencyBreakdown ?? [],
    dailyBreakdown: result?.dailyBreakdown ?? [],
  };
}
