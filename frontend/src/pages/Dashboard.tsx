import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import LivePulse from "../components/LivePulse";
import {
  EmptyState,
  ErrorNote,
  Input,
  LoadingBlock,
  PageHeader,
  Button,
} from "../components/ui";
import { addDays, formatDayLabel, formatDateTime, toDateInput } from "../lib/format";
import { formatMoney, formatPlain, minorDigits } from "../lib/money";
import { useLedger, useUsage } from "../lib/queries";
import { useLive } from "../lib/socket";

const PRESETS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
];

// Hex values (not CSS variables) because SVG attributes can't resolve var().
const CLOTH = "#1f5c4d";
const RULE = "#c9d4c7";
const INK_SOFT = "#4a5a70";

/** Every UTC day from..to, so days without activity show as empty bars. */
function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  for (let d = start; d <= end && days.length < 400; d = new Date(d.getTime() + 86_400_000)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export default function Dashboard() {
  const today = toDateInput(new Date());
  const [from, setFrom] = useState(() => toDateInput(addDays(new Date(), -29)));
  const [to, setTo] = useState(today);
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);

  const { data, error, isLoading, isFetching } = useUsage(from, to);
  const { recent } = useLive();
  const latest = useLedger(1, 5);
  const [measure, setMeasure] = useState<"volume" | "transactions">("volume");

  const currencies = data?.currencyBreakdown.map((c) => c.currency) ?? [];
  const currency =
    chosenCurrency && currencies.includes(chosenCurrency)
      ? chosenCurrency
      : (currencies.includes("INR") ? "INR" : currencies[0]);

  const series = useMemo(() => {
    if (!data || !currency) return [];
    const byDay = new Map(
      data.dailyBreakdown.filter((d) => d.currency === currency).map((d) => [d.date, d])
    );
    const digits = minorDigits(currency);
    return eachDay(from, to).map((date) => {
      const row = byDay.get(date);
      return {
        date,
        label: formatDayLabel(date),
        transactions: row?.transactions ?? 0,
        volumeMinor: row?.totalDebit ?? 0,
        volume: (row?.totalDebit ?? 0) / 10 ** digits,
      };
    });
  }, [data, currency, from, to]);

  const applyPreset = (days: number) => {
    setFrom(toDateInput(addDays(new Date(), -(days - 1))));
    setTo(today);
  };

  const invalidRange = from > to;
  const total = data?.summary.totalTransactions ?? 0;

  return (
    <>
      <PageHeader
        title="Overview"
        intro={
          data
            ? `${total.toLocaleString()} transaction${total === 1 ? "" : "s"} recorded between ${formatDayLabel(from)} and ${formatDayLabel(to)}.`
            : "Activity across your ledger."
        }
        actions={
          <>
            {PRESETS.map((p) => (
              <Button key={p.days} variant="secondary" onClick={() => applyPreset(p.days)}>
                {p.label}
              </Button>
            ))}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="range-from" className="mb-1 block text-sm font-medium">
            From
          </label>
          <Input id="range-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="range-to" className="mb-1 block text-sm font-medium">
            To
          </label>
          <Input id="range-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
        {invalidRange && (
          <p role="alert" className="pb-2 text-sm text-madder">
            The start date must be on or before the end date.
          </p>
        )}
      </div>

      {isLoading && <LoadingBlock label="Loading activity" />}
      <ErrorNote error={error} />

      {data && data.currencyBreakdown.length === 0 && (
        <EmptyState title="No activity in this period">
          Widen the date range, or record a transaction in the Ledger.
        </EmptyState>
      )}

      {data && !invalidRange && (
        <dl className="mb-8 grid gap-4 border-b border-rule-strong pb-6 sm:grid-cols-3">
          {[
            ["Transactions in period", total.toLocaleString()],
            [
              "Daily average",
              (total / Math.max(eachDay(from, to).length, 1)).toLocaleString(undefined, {
                maximumFractionDigits: 2,
              }),
            ],
            ["Currencies used", String(currencies.length)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-ink-soft">{label}</dt>
              <dd className="num text-2xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {data && currency && (
        <div className={isFetching ? "opacity-70 transition-opacity" : ""}>
          <section aria-labelledby="chart-heading" className="mb-10">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="chart-heading" className="font-serif text-xl font-semibold">
                Daily {measure === "volume" ? "volume" : "transactions"} in {currency}
              </h2>
              <Button
                variant="quiet"
                onClick={() => setMeasure(measure === "volume" ? "transactions" : "volume")}
              >
                Show {measure === "volume" ? "transaction count" : "volume"}
              </Button>
              {currencies.length > 1 && (
                <div role="group" aria-label="Currency" className="flex gap-1.5">
                  {currencies.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={c === currency}
                      onClick={() => setChosenCurrency(c)}
                      className={`rounded-full border px-3 py-1 text-sm font-medium ${
                        c === currency
                          ? "border-cloth bg-cloth text-sheet"
                          : "border-rule-strong bg-sheet text-ink-soft hover:bg-cloth-wash"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              role="img"
              aria-label={`Bar chart of daily ${currency} ${measure}, ${series.length} days. The table below gives the totals.`}
              className="h-64 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={RULE} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: INK_SOFT, fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: RULE }}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: INK_SOFT, fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={measure === "volume"}
                    width={56}
                    tickFormatter={(v: number) =>
                      new Intl.NumberFormat(undefined, { notation: "compact" }).format(v)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#dcebe4" }}
                    contentStyle={{
                      background: "#f8faf5",
                      border: "1px solid #9fb0a0",
                      borderRadius: 4,
                      fontSize: 13,
                    }}
                    formatter={(_value, _name, item) => {
                      const p = item.payload as (typeof series)[number];
                      return [
                        `${formatMoney(p.volumeMinor, currency)} across ${p.transactions} transaction${p.transactions === 1 ? "" : "s"}`,
                        "Activity",
                      ];
                    }}
                  />
                  <Bar dataKey={measure} fill={CLOTH} radius={[2, 2, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
            <section aria-labelledby="breakdown-heading">
              <h2 id="breakdown-heading" className="mb-3 font-serif text-xl font-semibold">
                By currency
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[24rem] text-sm">
                  <thead>
                    <tr className="border-b border-rule-strong text-xs text-ink-soft">
                      <th className="py-2 text-left font-semibold">Currency</th>
                      <th className="py-2 text-right font-semibold">Transactions</th>
                      <th className="py-2 text-right font-semibold">Debit</th>
                      <th className="py-2 text-right font-semibold">Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.currencyBreakdown.map((row) => (
                      <tr key={row.currency} className="border-b border-rule">
                        <th scope="row" className="py-2.5 text-left font-semibold">
                          {row.currency}
                        </th>
                        <td className="num py-2.5 text-right">{row.transactions.toLocaleString()}</td>
                        <td className="num py-2.5 text-right">
                          {formatPlain(row.totalDebit, row.currency)}
                        </td>
                        <td className="num py-2.5 text-right">
                          {formatPlain(row.totalCredit, row.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                Each currency is totalled separately. Debit and credit match for every balanced transaction.
              </p>
            </section>

            <LiveFeed recent={recent} />
          </div>
        </div>
      )}

      {/* Show the live feed even when the selected range has no data */}
      {data && !currency && (
        <div className="mt-10 max-w-sm">
          <LiveFeed recent={recent} />
        </div>
      )}

      <section aria-labelledby="latest-heading" className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="latest-heading" className="font-serif text-xl font-semibold">
            Latest ledger entries
          </h2>
          <Link to="/ledger" className="text-sm font-semibold text-cloth underline underline-offset-2">
            View all
          </Link>
        </div>
        <ErrorNote error={latest.error} />
        {latest.data?.transactions.length === 0 && (
          <p className="text-sm text-ink-soft">No transactions yet.</p>
        )}
        <ul className="border-t border-rule-strong">
          {latest.data?.transactions.map((t) => (
            <li key={t._id} className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5 text-sm">
              <Link
                to={`/ledger/${encodeURIComponent(t.transactionId)}`}
                state={{ txn: t }}
                className="min-w-0 truncate font-medium hover:underline"
              >
                {t.description || t.transactionId}
              </Link>
              <span className="num shrink-0 font-semibold">
                {formatMoney(
                  t.entries.filter((e) => e.side === "debit").reduce((s, e) => s + e.amount, 0),
                  t.currency
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <LivePulse />
    </>
  );
}

function LiveFeed({ recent }: { recent: ReturnType<typeof useLive>["recent"] }) {
  return (
    <section aria-labelledby="live-heading">
      <h2 id="live-heading" className="mb-3 font-serif text-xl font-semibold">
        Just recorded
      </h2>
      {recent.length === 0 ? (
        <p className="border-y border-dashed border-rule-strong py-6 text-sm text-ink-soft">
          New transactions appear here the moment anyone in your organization records them.
        </p>
      ) : (
        <ul aria-live="polite" className="border-t border-rule-strong">
          {recent.map((t) => (
            <li key={t.transactionId} className="flex items-baseline justify-between gap-3 border-b border-rule py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium" title={t.transactionId}>
                  {t.transactionId}
                </p>
                <p className="num text-xs text-ink-soft">{formatDateTime(t.createdAt)}</p>
              </div>
              <p className="num shrink-0 font-semibold">{formatMoney(t.amount, t.currency)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
