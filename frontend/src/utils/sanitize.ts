import DOMPurify from 'dompurify';
import type { LedgerTransaction } from '../types/ledger';

// Server ka text plain text bana deta hai: tags hat jate hain, sirf text bachta hai.
// Entities wapas decode karte hain, warna "A & B" screen par "A &amp; B" dikhta.
export function cleanText(dirty: string): string {
  const html = DOMPurify.sanitize(dirty, { ALLOWED_TAGS: [], ALLOWED_ATTR: [], KEEP_CONTENT: true });
  const box = document.createElement('textarea');
  box.innerHTML = html;
  return box.value;
}

export function sanitizeTransaction(t: LedgerTransaction): LedgerTransaction {
  return {
    ...t,
    transactionId: cleanText(t.transactionId),
    eventId: cleanText(t.eventId),
    currency: cleanText(t.currency),
    description: t.description === undefined ? undefined : cleanText(t.description),
    entries: t.entries?.map((e) => ({
      ...e,
      transactionId: cleanText(e.transactionId),
      accountId: cleanText(e.accountId),
    })),
  };
}