import { Link, useLocation, useParams } from "react-router-dom";

import JournalBlock from "../components/JournalBlock";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader } from "../components/ui";
import { formatDateTime } from "../lib/format";
import { useTransaction } from "../lib/queries";
import type { LedgerTransaction } from "../lib/types";

export default function TransactionDetail() {
  const { transactionId = "" } = useParams();
  const location = useLocation() as { state: { txn?: LedgerTransaction } | null };
  const passed =
    location.state?.txn?.transactionId === transactionId ? location.state.txn : undefined;
  const { data, error, isLoading } = useTransaction(transactionId, passed);
  const txn = passed ?? data;

  return (
    <>
      <Link to="/ledger" className="text-sm font-semibold text-cloth underline underline-offset-2">
        Back to ledger
      </Link>
      <div className="mt-3">
        <PageHeader title="Transaction details" />
      </div>

      {isLoading && !txn && <LoadingBlock label="Finding transaction" />}
      <ErrorNote error={error} />
      {!txn && data === null && (
        <EmptyState title="Transaction not found">
          It was not found in this organization's ledger.
        </EmptyState>
      )}

      {txn && (
        <>
          <dl className="mb-8 grid gap-4 text-sm sm:grid-cols-2">
            {[
              ["Transaction ID", txn.transactionId],
              ["Event ID", txn.eventId],
              ["Created", formatDateTime(txn.createdAt)],
              ["Updated", formatDateTime(txn.updatedAt)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-ink-soft">{label}</dt>
                <dd className="break-all font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <JournalBlock txn={txn} />
        </>
      )}
    </>
  );
}
