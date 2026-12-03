import { getBody } from './client';
import { endpoints, requireEndpoint } from './endpoints';
import { isMock } from './mockSession';
import type { UsagePoint } from '../types';

export interface CurrencyUsage {
  currency: string;
  transactions: number;
  amount: number; // minor units
}

export interface UsageSummary {
  transactions: number;
  amount: number | null;
}

export interface UsageReport {
  points: UsagePoint[];
  summary: UsageSummary | null;
  currencies: CurrencyUsage[];
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);

const ymd = (d: Date) => d.toISOString().slice(0, 10);

function dateKeys(days: number): string[] {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1 - i));
    return ymd(d);
  });
}

// Field ka exact naam pata na ho tab bhi chale, isliye common naam try karte hain
const COUNT_KEYS = ['transactionCount', 'transactions', 'totalTransactions', 'count'];
const AMOUNT_KEYS = ['totalAmount', 'amount', 'totalDebit', 'totalVolume', 'volume', 'total'];
const DATE_KEYS = ['date', 'day', '_id'];

function num(r: Rec, keys: string[]): number | null {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}

function str(r: Rec, keys: string[]): string | null {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'string' && v) return v;
  }
  return null;
}

function parseReport(body: unknown, keys: string[]): UsageReport {
  const root = isRec(body) ? body : {};
  const data = isRec(root.data) ? root.data : root;

  const daily = Array.isArray(data.dailyBreakdown) ? data.dailyBreakdown.filter(isRec) : [];
  const byCurrency = Array.isArray(data.currencyBreakdown) ? data.currencyBreakdown.filter(isRec) : [];
  const rawSummary = isRec(data.summary) ? data.summary : null;

  // Din-wise: transactions sab gine jate hain, amount sirf INR ka (chart INR mein hai)
  const byDate = new Map<string, UsagePoint>();
  for (const row of daily) {
    const date = str(row, DATE_KEYS)?.slice(0, 10);
    if (!date) continue;
    const point = byDate.get(date) ?? { date, transactions: 0, amount: 0 };
    point.transactions += num(row, COUNT_KEYS) ?? 0;
    const currency = str(row, ['currency']);
    if (!currency || currency === 'INR') point.amount += num(row, AMOUNT_KEYS) ?? 0;
    byDate.set(date, point);
  }

  const points = keys.map((k) => byDate.get(k) ?? { date: k, transactions: 0, amount: 0 });

  const currencies: CurrencyUsage[] = byCurrency
    .map((row) => ({
      currency: str(row, ['currency', '_id']) ?? '',
      transactions: num(row, COUNT_KEYS) ?? 0,
      amount: num(row, AMOUNT_KEYS) ?? 0,
    }))
    .filter((c) => c.currency);

  const summary: UsageSummary | null = rawSummary
    ? {
        transactions: num(rawSummary, COUNT_KEYS) ?? points.reduce((s, p) => s + p.transactions, 0),
        amount: num(rawSummary, AMOUNT_KEYS),
      }
    : null;

  return { points, summary, currencies };
}

export async function getUsageReport(days: number): Promise<UsageReport> {
  const keys = dateKeys(days);

  if (isMock()) {
    await new Promise((r) => setTimeout(r, 400));
    const points = keys.map((date, i) => {
      const transactions = Math.round(40 + 25 * Math.sin(i / 3) + Math.random() * 15);
      return { date, transactions, amount: transactions * (45000 + Math.round(Math.random() * 20000)) };
    });
    const total = points.reduce((s, p) => s + p.transactions, 0);
    const amount = points.reduce((s, p) => s + p.amount, 0);
    return {
      points,
      summary: { transactions: total, amount },
      currencies: [{ currency: 'INR', transactions: total, amount }],
    };
  }

  const path = requireEndpoint(endpoints.usage, 'Usage');
  const body = await getBody(path, { from: keys[0], to: keys[keys.length - 1] });
  if (import.meta.env.DEV) console.debug('[analytics] raw response', body);
  return parseReport(body, keys);
}