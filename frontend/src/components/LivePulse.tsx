import { useCallback, useEffect, useRef, useState } from "react";

import { COLORS, drawFrame, lifespan, type Particle, type TxStatus } from "../canvas/drawPulse";
import { useAttempts } from "../lib/attempts";
import { useLive } from "../lib/socket";
import { Button } from "./ui";

const HEIGHT = 160;

const LEGEND: Array<{ status: TxStatus; label: string }> = [
  { status: "success", label: "Saved" },
  { status: "failed", label: "Not saved" },
  { status: "rolled_back", label: "Unconfirmed" },
];

/**
 * Animated flow of transactions. Saved ones come from the server's socket
 * events. The server sends nothing for failures, so those come from this
 * user's own submissions.
 */
export default function LivePulse() {
  const { recent } = useLive();
  const { attempts } = useAttempts();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const nextId = useRef(1);
  const dirty = useRef(true);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Only animate what arrives while this panel is on screen.
  const seen = useRef(new Set(recent.map((t) => t.transactionId)));
  const lastAttempt = useRef(attempts[0]?.at);

  const spawn = useCallback(
    (status: TxStatus, delay = 0) => {
      if (reduced) return;
      particles.current.push({
        id: nextId.current++,
        status,
        bornAt: performance.now() / 1000 + delay,
        jitter: (Math.random() - 0.5) * 16,
      });
      if (particles.current.length > 40) particles.current.shift();
    },
    [reduced]
  );

  useEffect(() => {
    for (const t of recent) {
      if (seen.current.has(t.transactionId)) continue;
      seen.current.add(t.transactionId);
      spawn("success");
    }
  }, [recent, spawn]);

  useEffect(() => {
    const latest = attempts[0];
    if (!latest || latest.at === lastAttempt.current) return;
    lastAttempt.current = latest.at;
    if (latest.status === "rejected") spawn("failed");
    if (latest.status === "unconfirmed") spawn("rolled_back");
  }, [attempts, spawn]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !wrap || !ctx) return;
    let width = 0;

    const resize = () => {
      width = wrap.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${HEIGHT}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty.current = true;
      drawFrame(ctx, width, HEIGHT, [], 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    let raf = 0;
    const frame = () => {
      const now = performance.now() / 1000;
      particles.current = particles.current.filter((p) => now - p.bornAt < lifespan(p.status));
      if (particles.current.length > 0 || dirty.current) {
        drawFrame(ctx, width, HEIGHT, particles.current, now);
        dirty.current = particles.current.length > 0;
      }
      raf = requestAnimationFrame(frame);
    };
    if (!reduced) raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [reduced]);

  const preview = () => LEGEND.forEach((l, i) => spawn(l.status, i * 0.5));

  return (
    <section aria-labelledby="pulse-heading" className="mt-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="pulse-heading" className="font-serif text-xl font-semibold">
          Live transaction flow
        </h2>
        {!reduced && (
          <Button variant="quiet" onClick={preview}>
            Preview animation
          </Button>
        )}
      </div>
      <div ref={wrapRef} className="w-full overflow-hidden border-y border-rule">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Diagram of transactions moving from your app through the API to the ledger"
          className="block"
        />
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-xs text-ink-soft">
        {LEGEND.map((l) => (
          <li key={l.status} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ backgroundColor: COLORS[l.status] }} />
            {l.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
