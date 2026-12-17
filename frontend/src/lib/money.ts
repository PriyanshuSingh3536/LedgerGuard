/**
 * The backend stores every amount as a safe integer. This app treats those
 * integers as MINOR units (paise, cents), which is the usual convention for
 * integer money. If your backend stores whole units instead, set this to false.
 */
const AMOUNTS_ARE_MINOR_UNITS = true;

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatter(currency: string): Intl.NumberFormat {
  const key = currency.toUpperCase();
  let f = formatterCache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, { style: "currency", currency: key });
    } catch {
      f = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2 });
    }
    formatterCache.set(key, f);
  }
  return f;
}

/** Decimal places the currency uses (INR 2, JPY 0, KWD 3). */
export function minorDigits(currency: string): number {
  if (!AMOUNTS_ARE_MINOR_UNITS) return 0;
  return formatter(currency).resolvedOptions().maximumFractionDigits ?? 2;
}

/** 123456 -> "₹1,234.56" */
export function formatMoney(amount: number, currency: string): string {
  const digits = minorDigits(currency);
  return formatter(currency).format(amount / 10 ** digits);
}

/** 123456 -> "1,234.56" (no symbol; used inside Dr/Cr columns) */
export function formatPlain(amount: number, currency: string): string {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 10 ** digits);
}

/**
 * "1,234.56" -> 123456. Done with string maths, never floats, so
 * 0.1 + 0.2 style errors can't leak into a ledger. Returns null if invalid.
 */
export function toMinor(input: string, currency: string): number | null {
  const digits = minorDigits(currency);
  const cleaned = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const [whole, fraction = ""] = cleaned.split(".");
  if (fraction.length > digits) return null; // would lose precision

  const minor = Number(whole + fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** 123456 -> "1234.56" for pre-filling an input. */
export function toInputValue(amount: number, currency: string): string {
  const digits = minorDigits(currency);
  if (digits === 0) return String(amount);
  const s = String(amount).padStart(digits + 1, "0");
  return `${s.slice(0, -digits)}.${s.slice(-digits)}`;
}
