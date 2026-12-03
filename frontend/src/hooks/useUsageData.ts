import { useEffect, useState } from 'react';
import { getUsageReport, type CurrencyUsage, type UsageReport, type UsageSummary } from '../api/usage';
import { useSocket } from '../context/SocketContext';
import type { UsagePoint } from '../types';

const EMPTY: UsageReport = { points: [], summary: null, currencies: [] };

export function useUsageData(days: number) {
  const { subscribe } = useSocket();
  const [report, setReport] = useState<UsageReport>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Analytics API se history
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getUsageReport(days)
      .then((r) => { if (!cancelled) setReport(r); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days]);

  // Live updates: aaj ke point aur summary mein jodte hain
  // Maanta hai ki usage:update ek delta hai ("itna aur jura"), total nahi. Sanjana se confirm karo.
  useEffect(
    () =>
      subscribe('usage:update', (u) =>
        setReport((prev) => {
          if (prev.points.length === 0) return prev;

          const points: UsagePoint[] = [...prev.points];
          const i = points.findIndex((p) => p.date === u.date);
          if (i >= 0) {
            points[i] = {
              ...points[i],
              transactions: points[i].transactions + u.transactions,
              amount: points[i].amount + u.amount,
            };
          } else {
            points.push({ ...u });
            while (points.length > days) points.shift();
          }

          const summary: UsageSummary | null = prev.summary
            ? {
                transactions: prev.summary.transactions + u.transactions,
                amount: prev.summary.amount === null ? null : prev.summary.amount + u.amount,
              }
            : null;

          return { ...prev, points, summary };
        })
      ),
    [subscribe, days]
  );

  return {
    data: report.points,
    summary: report.summary,
    currencies: report.currencies as CurrencyUsage[],
    loading,
    error,
  };
}