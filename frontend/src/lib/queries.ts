import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { request } from "./api";
import type {
  CreateInvoiceInput,
  CreateLedgerTransactionInput,
  CreateLedgerTransactionResult,
  Invoice,
  InvoicePage,
  InvoiceStatus,
  LedgerPage,
  Payment,
  RecordPaymentInput,
  UsageAnalytics,
} from "./types";

/* ---------------- Ledger ---------------- */

export function useLedger(page: number, limit = 10) {
  return useQuery({
    queryKey: ["ledger", page, limit],
    queryFn: () => request<LedgerPage>("/api/ledger", { query: { page, limit } }),
    placeholderData: keepPreviousData,
  });
}

/**
 * The backend has no "get one transaction" route, so walk the list pages.
 * Resolves to null if it isn't found. Capped at 2,000 newest records.
 */
export function useTransaction(transactionId: string, known?: unknown) {
  return useQuery({
    queryKey: ["ledger", "detail", transactionId],
    enabled: Boolean(transactionId) && !known,
    queryFn: async () => {
      for (let page = 1; page <= 20; page++) {
        const data = await request<LedgerPage>("/api/ledger", { query: { page, limit: 100 } });
        const found = data.transactions.find((t) => t.transactionId === transactionId);
        if (found) return found;
        if (page >= data.pagination.totalPages) break;
      }
      return null;
    },
  });
}

export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLedgerTransactionInput) =>
      request<CreateLedgerTransactionResult>("/api/ledger", {
        method: "POST",
        body: input,
      }),
    // Refresh after failures too: an unconfirmed request may have been saved.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["ledger"] });
      void qc.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

/* ---------------- Analytics ---------------- */

export function useUsage(from: string, to: string) {
  return useQuery({
    queryKey: ["analytics", from, to],
    queryFn: () => request<UsageAnalytics>("/api/analytics/usage", { query: { from, to } }),
    enabled: Boolean(from && to && from <= to),
    placeholderData: keepPreviousData,
  });
}

/* ---------------- Billing ---------------- */

export function useInvoices(opts: {
  page: number;
  limit?: number;
  status?: InvoiceStatus | "";
  customerId?: string;
}) {
  const { page, limit = 10, status, customerId } = opts;
  return useQuery({
    queryKey: ["invoices", page, limit, status ?? "", customerId ?? ""],
    queryFn: () =>
      request<InvoicePage>("/api/billing/invoices", {
        query: { page, limit, status: status || undefined, customerId: customerId || undefined },
      }),
    placeholderData: keepPreviousData,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvoiceInput) =>
      request<Invoice>("/api/billing/invoices", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invoices"] }),
  });
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPaymentInput) =>
      request<Payment>("/api/billing/payments", { method: "POST", body: input }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["invoices"] }),
  });
}
