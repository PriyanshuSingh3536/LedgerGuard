import { useState } from "react";

import { Button, ErrorNote, LoadingBlock, PageHeader } from "../components/ui";
import { request } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLedger } from "../lib/queries";

function Details({ items }: { items: Array<[string, string]> }) {
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-ink-soft">{label}</dt>
          <dd className="break-all font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Organization() {
  const { user } = useAuth();
  const ledger = useLedger(1, 100);
  const [checking, setChecking] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const check = async () => {
    setChecking(true);
    setConnected(false);
    setError(null);
    try {
      await request("/api/tenant/health");
      setConnected(true);
    } catch (err) {
      setError(err);
    } finally {
      setChecking(false);
    }
  };

  const currencies = [...new Set(ledger.data?.transactions.map((t) => t.currency))].sort();
  const heading = "mb-3 font-serif text-xl font-semibold";

  return (
    <>
      <PageHeader title="Organization" intro="Your account and your organization's private ledger." />

      <section className="mb-10">
        <h2 className={heading}>Account</h2>
        <Details
          items={[
            ["Organization ID", user?.organizationId ?? ""],
            ["User ID", user?.userId ?? ""],
            ["Role", user?.role ?? ""],
          ]}
        />
      </section>

      <section className="mb-10">
        <h2 className={heading}>Ledger overview</h2>
        {ledger.isLoading && <LoadingBlock label="Loading" />}
        <ErrorNote error={ledger.error} />
        {ledger.data && (
          <Details
            items={[
              ["Transactions", ledger.data.pagination.totalRecords.toLocaleString()],
              ["Currencies (latest 100 records)", currencies.join(", ") || "None yet"],
            ]}
          />
        )}
      </section>

      <section>
        <h2 className={heading}>Tenant database</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={check} loading={checking}>
            Check connection
          </Button>
          {connected && (
            <p role="status" className="text-sm font-medium text-cloth">
              Connected
            </p>
          )}
        </div>
        <div className="mt-3 max-w-md">
          <ErrorNote error={error} />
        </div>
      </section>
    </>
  );
}
