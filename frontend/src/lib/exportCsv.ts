import { toInputValue } from "./money";
import type { LedgerTransaction } from "./types";

// Text starting with = + - @ can run as a formula in Excel, so prefix it with '.
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per ledger entry, so debit and credit columns can be summed. */
export function downloadLedgerCsv(transactions: LedgerTransaction[]) {
  const header = [
    "Transaction ID", "Event ID", "Created", "Description", "Currency", "Account", "Debit", "Credit",
  ];
  const rows = transactions.flatMap((t) =>
    t.entries.map((e) => [
      t.transactionId,
      t.eventId,
      t.createdAt,
      t.description ?? "",
      t.currency,
      e.accountId,
      e.side === "debit" ? toInputValue(e.amount, t.currency) : "",
      e.side === "credit" ? toInputValue(e.amount, t.currency) : "",
    ])
  );
  const csv = "\ufeff" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
