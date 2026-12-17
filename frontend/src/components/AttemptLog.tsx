import { useState } from "react";

import { useAttempts, useSubmitTransaction, type Attempt, type AttemptStatus } from "../lib/attempts";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { formatMoney } from "../lib/money";
import { Button, useToast } from "./ui";

const statusText: Record<AttemptStatus, { label: string; classes: string }> = {
  saved: { label: "Saved", classes: "bg-cloth-wash text-cloth-deep" },
  duplicate: { label: "Already recorded", classes: "bg-cloth-wash text-cloth-deep" },
  processing: { label: "Processing", classes: "bg-amber-wash text-amber-ink" },
  unconfirmed: { label: "Unconfirmed", classes: "bg-amber-wash text-amber-ink" },
  rejected: { label: "Not saved", classes: "bg-madder-wash text-madder" },
};

const total = (a: Attempt) =>
  a.input.entries.filter((e) => e.side === "debit").reduce((sum, e) => sum + e.amount, 0);

export default function AttemptLog() {
  const { canWrite } = useAuth();
  const { attempts, clear } = useAttempts();
  const { submit, isPending } = useSubmitTransaction();
  const toast = useToast();
  const [retrying, setRetrying] = useState<string | null>(null);

  if (attempts.length === 0) return null;

  // Resends the exact same request, so the server's eventId check stops duplicates.
  const retry = async (attempt: Attempt) => {
    setRetrying(attempt.input.eventId);
    try {
      const result = await submit(attempt.input);
      toast(
        result.duplicate ? "info" : "success",
        result.duplicate ? "It was already saved. Nothing changed." : "Transaction recorded."
      );
    } catch (error) {
      toast("info", error instanceof Error ? error.message : "Retry failed.");
    } finally {
      setRetrying(null);
    }
  };

  return (
    <section aria-labelledby="attempts-heading" className="mt-10">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="attempts-heading" className="font-serif text-xl font-semibold">
          Submissions this session
        </h2>
        <Button variant="quiet" onClick={clear}>
          Clear
        </Button>
      </div>
      <ul className="border-t border-rule-strong">
        {attempts.map((a) => (
          <li
            key={a.input.eventId}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-2.5 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{a.input.description || a.input.transactionId}</p>
              <p className="text-xs text-ink-soft">
                {formatDateTime(a.at)} · {a.message}
              </p>
            </div>
            <span className="num font-semibold">{formatMoney(total(a), a.input.currency)}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusText[a.status].classes}`}
            >
              {statusText[a.status].label}
            </span>
            {canWrite && (a.status === "unconfirmed" || a.status === "processing") && (
              <Button
                variant="secondary"
                disabled={isPending}
                loading={retrying === a.input.eventId}
                onClick={() => retry(a)}
              >
                Retry safely
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
