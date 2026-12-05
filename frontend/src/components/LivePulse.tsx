import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS, drawFrame, lifespan, type Particle, type PulseStatus } from '../canvas/drawPulse';
import { useSocket } from '../context/SocketContext';
import type { TxStatus } from '../types/socket';

const HEIGHT = 160;

const LEGEND: Array<{ status: TxStatus; label: string }> = [
  { status: 'success', label: 'Saved' },
  { status: 'failed', label: 'Failed' },
  { status: 'rolled_back', label: 'Rolled back' },
];

function toPulseStatus(s: string): PulseStatus {
  return s === 'success' || s === 'failed' || s === 'rolled_back' ? s : 'unknown';
}

export default function LivePulse() {
  const { subscribe, status } = useSocket();

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const size = useRef({ w: 0, h: HEIGHT });
  const nextId = useRef(1);
  const dirty = useRef(true); // idle mein bar-bar redraw na ho
  const reduced = useRef(false);

  const [counts, setCounts] = useState<Record<TxStatus, number>>({ success: 0, failed: 0, rolled_back: 0 });

  const spawn = useCallback((s: PulseStatus, delay = 0, countIt = true) => {
    if (countIt && s !== 'unknown') setCounts((c) => ({ ...c, [s]: c[s] + 1 }));
    if (reduced.current) return; // animation band hai, sirf counts badhte hain
    particles.current.push({
      id: nextId.current++,
      status: s,
      bornAt: performance.now() / 1000 + delay,
      jitter: (Math.random() - 0.5) * 16,
    });
    if (particles.current.length > 40) particles.current.shift();
    dirty.current = true;
  }, []);

  // Socket events sunna
  useEffect(
    () => subscribe('transaction:update', (e) => spawn(toPulseStatus(e.status))),
    [subscribe, spawn]
  );

  // Animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !wrap || !ctx) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.current = motion.matches;

    const resize = () => {
      const w = wrap.clientWidth;
      if (w === 0) return;
      const dpr = window.devicePixelRatio || 1; // retina screens par sharp rehne ke liye
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${HEIGHT}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.current = { w, h: HEIGHT };
      dirty.current = true;
      if (reduced.current) drawFrame(ctx, w, HEIGHT, [], 0); // sirf static nodes
    };

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    let raf = 0;
    const frame = () => {
      const now = performance.now() / 1000;
      particles.current = particles.current.filter((p) => now - p.bornAt < lifespan(p.status));
      if (particles.current.length > 0 || dirty.current) {
        drawFrame(ctx, size.current.w, size.current.h, particles.current, now);
        dirty.current = particles.current.length > 0;
      }
      raf = requestAnimationFrame(frame);
    };
    if (!reduced.current) raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  // Demo ke liye: real backend par events kam aate hain, isse teeno animations dikh jati hain
  const preview = () => {
    spawn('success', 0, false);
    spawn('failed', 0.5, false);
    spawn('rolled_back', 1.0, false);
  };

  return (
    <div className="rounded-xl bg-slate-900 p-4 text-white shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Live transaction flow</h3>
        <button
          onClick={preview}
          className="rounded-lg border border-slate-600 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
        >
          Preview animation
        </button>
      </div>

      <div ref={wrapRef} className="w-full">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Animated diagram of live transactions moving from the client through the gateway to the ledger"
          className="block"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300">
        {LEGEND.map((l) => (
          <span key={l.status} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[l.status] }} />
            {l.label}: <b className="text-white">{counts[l.status]}</b>
          </span>
        ))}
        {status === 'disabled' && (
          <span className="text-slate-400">Live updates are off. Use Preview to see the animation.</span>
        )}
      </div>
    </div>
  );
}