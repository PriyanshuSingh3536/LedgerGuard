import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { ApiError } from "./api";
import { useAuth } from "./auth";
import { useCreateTransaction } from "./queries";
import type { CreateLedgerTransactionInput } from "./types";

export type AttemptStatus = "saved" | "duplicate" | "processing" | "rejected" | "unconfirmed";

export interface Attempt {
  input: CreateLedgerTransactionInput;
  status: AttemptStatus;
  message: string;
  at: string;
}

interface AttemptsState {
  attempts: Attempt[];
  record: (attempt: Omit<Attempt, "at">) => void;
  clear: () => void;
}

const AttemptsContext = createContext<AttemptsState | null>(null);

export function AttemptsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const org = user?.organizationId ?? "";
  // Kept per organization so one tenant never sees another tenant's attempts.
  const [byOrg, setByOrg] = useState<Record<string, Attempt[]>>({});

  // One row per eventId: a retry updates the row instead of adding a new one.
  const record = useCallback(
    (attempt: Omit<Attempt, "at">) =>
      setByOrg((prev) => ({
        ...prev,
        [org]: [
          { ...attempt, at: new Date().toISOString() },
          ...(prev[org] ?? []).filter((a) => a.input.eventId !== attempt.input.eventId),
        ].slice(0, 20),
      })),
    [org]
  );
  const clear = useCallback(() => setByOrg((prev) => ({ ...prev, [org]: [] })), [org]);

  const value = useMemo(
    () => ({ attempts: byOrg[org] ?? [], record, clear }),
    [byOrg, org, record, clear]
  );
  return <AttemptsContext.Provider value={value}>{children}</AttemptsContext.Provider>;
}

export function useAttempts() {
  const ctx = useContext(AttemptsContext);
  if (!ctx) throw new Error("useAttempts must be used inside <AttemptsProvider>");
  return ctx;
}

/** No reply, or a server error: the write may or may not have happened. */
export const isUnconfirmed = (error: unknown) =>
  !(error instanceof ApiError) || error.status === 0 || error.status >= 500;

/** Create a transaction and note what happened in the attempt log. */
export function useSubmitTransaction() {
  const create = useCreateTransaction();
  const { record } = useAttempts();
  const { mutateAsync } = create;

  const submit = useCallback(
    async (input: CreateLedgerTransactionInput) => {
      try {
        const result = await mutateAsync(input);
        record({
          input,
          status: result.duplicate ? "duplicate" : "saved",
          message: result.duplicate ? "Already recorded. No copy was made." : "Saved to the ledger.",
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Request failed";
        const processing =
          error instanceof ApiError && error.status === 409 && /processing/i.test(message);
        record({
          input,
          message,
          status: processing ? "processing" : isUnconfirmed(error) ? "unconfirmed" : "rejected",
        });
        throw error;
      }
    },
    [mutateAsync, record]
  );

  return { submit, error: create.error, isPending: create.isPending };
}
