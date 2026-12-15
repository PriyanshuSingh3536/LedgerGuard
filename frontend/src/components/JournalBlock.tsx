import { Link } from "react-router-dom";

import { formatDateTime } from "../lib/format";
import { formatPlain } from "../lib/money";
import type { LedgerTransaction } from "../lib/types";

/** One journal block: description, then Account | Debit | Credit, then totals. */
export default function JournalBlock({ txn }: { txn: LedgerTransaction }) {
  const debits = txn.entries.filter((e) => e.side === "debit");
  const credits = txn.entries.filter((e) => e.side === "credit");
  const debitTotal = debits.reduce((sum, e) => sum + e.amount, 0);
  const creditTotal = credits.reduce((sum, e) => sum + e.amount, 0);
  const cols = "grid grid-cols-[1fr_6.5rem_6.5rem] gap-x-3 sm:grid-cols-[1fr_9rem_9rem]";

  return (
    <article className="border-b border-rule-strong py-5 first:pt-0">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <div className="min-w-0">
          <h3 className="font-serif text-lg font-semibold leading-snug">
            <Link
              to={`/ledger/${encodeURIComponent(txn.transactionId)}`}
              state={{ txn }}
              className="hover:underline"
            >
              {txn.description || "Untitled transaction"}
            </Link>
          </h3>
          <p className="text-xs text-ink-soft">
            <span className="num">{formatDateTime(txn.createdAt)}</span>
            {" · "}
            <span className="break-all" title="Transaction ID">
              {txn.transactionId}
            </span>
          </p>
        </div>
        <span className="rounded-sm border border-rule-strong px-2 py-0.5 text-xs font-semibold">
          {txn.currency}
        </span>
      </header>

      <div className="overflow-x-auto">
        <div className="min-w-[22rem]">
          <div className={`${cols} border-b border-rule pb-1 text-xs font-semibold text-ink-soft`}>
            <span>Account</span>
            <span className="text-right">Debit</span>
            <span className="text-right">Credit</span>
          </div>

          {[...debits, ...credits].map((entry) => (
            <div key={entry._id} className={`${cols} border-b border-rule/70 py-1.5 text-sm`}>
              {/* Journal convention: credited accounts are indented */}
              <span className={`break-words ${entry.side === "credit" ? "pl-6" : ""}`}>
                {entry.accountId}
              </span>
              <span className="num text-right">
                {entry.side === "debit" ? formatPlain(entry.amount, txn.currency) : ""}
              </span>
              <span className="num text-right">
                {entry.side === "credit" ? formatPlain(entry.amount, txn.currency) : ""}
              </span>
            </div>
          ))}

          <div className={`${cols} pt-2 text-sm font-semibold`}>
            <span className="text-ink-soft">Total</span>
            <span className="num double-rule pb-0.5 text-right">
              {formatPlain(debitTotal, txn.currency)}
            </span>
            <span className="num double-rule pb-0.5 text-right">
              {formatPlain(creditTotal, txn.currency)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
