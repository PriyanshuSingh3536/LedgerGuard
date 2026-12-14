import { useMemo, useState } from "react";

import AttemptLog from "../components/AttemptLog";
import JournalBlock from "../components/JournalBlock";
import NewTransactionDialog from "../components/NewTransactionDialog";
import {
  Button,
  EmptyState,
  ErrorNote,
  Input,
  LoadingBlock,
  PageHeader,
  Pagination,
  Select,
} from "../components/ui";
import { useAuth } from "../lib/auth";
import { downloadLedgerCsv } from "../lib/exportCsv";
import { useLedger } from "../lib/queries";

export default function Ledger() {
  const { canWrite } = useAuth();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, error, isLoading, isFetching } = useLedger(page);
  const [query, setQuery] = useState("");
  const [currency, setCurrency] = useState("");

  const transactions = data?.transactions ?? [];
  const currencies = [...new Set(transactions.map((t) => t.currency))].sort();
  // A currency picked on another page may not exist on this one.
  const activeCurrency = currencies.includes(currency) ? currency : "";

  // The backend has no search endpoint, so this filters the loaded page only.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.transactions ?? []).filter(
      (t) =>
        (!activeCurrency || t.currency === activeCurrency) &&
        (!q ||
          [t.transactionId, t.eventId, t.description ?? "", ...t.entries.map((e) => e.accountId)]
            .some((v) => v.toLowerCase().includes(q)))
    );
  }, [data, query, activeCurrency]);

  return (
    <>
      <PageHeader
        title="Ledger"
        intro="Every transaction is double-entry: its debits equal its credits. Newest first."
        actions={
          canWrite && <Button onClick={() => setCreating(true)}>New transaction</Button>
        }
      />

      {isLoading && <LoadingBlock label="Loading ledger" />}
      <ErrorNote error={error} />

      {data && data.transactions.length === 0 && (
        <EmptyState title="No transactions yet">
          {canWrite
            ? "Record your first transaction to start the ledger."
            : "Transactions recorded by your team will appear here."}
        </EmptyState>
      )}

      {data && data.transactions.length > 0 && (
        <div className={isFetching ? "opacity-70 transition-opacity" : ""}>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <Input
              aria-label="Search this page"
              placeholder="Search this page by ID, description or account"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sm:max-w-sm"
            />
            <Select
              aria-label="Currency"
              value={activeCurrency}
              onChange={(e) => setCurrency(e.target.value)}
              className="!w-auto"
            >
              <option value="">All currencies</option>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={visible.length === 0}
              onClick={() => downloadLedgerCsv(visible)}
              className="sm:ml-auto"
            >
              Export CSV
            </Button>
          </div>
          {visible.length === 0 && (
            <EmptyState title="Nothing on this page matches">
              Clear the search or check another page.
            </EmptyState>
          )}
          {visible.map((txn) => (
            <JournalBlock key={txn._id} txn={txn} />
          ))}
          <Pagination
            page={data.pagination.currentPage}
            totalPages={data.pagination.totalPages}
            total={data.pagination.totalRecords}
            noun="transaction"
            onChange={setPage}
          />
        </div>
      )}

      <AttemptLog />

      <NewTransactionDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
