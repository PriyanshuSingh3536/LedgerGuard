import type { TxStatus } from '../types/socket';

export type PulseStatus = TxStatus | 'unknown';
type NodeName = 'client' | 'gateway' | 'ledger';

export interface Particle {
  id: number;
  status: PulseStatus;
  bornAt: number; // seconds (performance.now() / 1000)
  jitter: number; // px, taaki dots ek ke upar ek na aayein
}

// Canvas mein Tailwind classes nahi chalti, isliye hex colors
export const COLORS: Record<PulseStatus, string> = {
  success: '#22c55e',
  failed: '#ef4444',
  rolled_back: '#f59e0b',
  unknown: '#94a3b8',
};

const NODE_R = 14;
const PAD = 64;
const RING_DURATION = 0.7;
const GLOW_DURATION = 0.6;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// Particle kitni der zinda rehta hai (seconds)
export function lifespan(status: PulseStatus): number {
  if (status === 'failed') return 1.5;
  if (status === 'rolled_back') return 3.0;
  return 2.3;
}

// Kis node par kab pahunchta hai
function arrivals(status: PulseStatus): Array<{ node: NodeName; at: number }> {
  if (status === 'failed') return [{ node: 'gateway', at: 0.9 }];
  if (status === 'rolled_back') {
    return [
      { node: 'ledger', at: 1.4 },
      { node: 'client', at: 2.8 },
    ];
  }
  return [{ node: 'ledger', at: 1.6 }];
}

// Particle ka x position, ya null agar wo ab dikhna nahi chahiye
function positionAt(status: PulseStatus, age: number, x: Record<NodeName, number>): number | null {
  if (age < 0) return null;
  if (status === 'failed') {
    return age <= 0.9 ? lerp(x.client, x.gateway, ease(age / 0.9)) : null;
  }
  if (status === 'rolled_back') {
    if (age <= 1.4) return lerp(x.client, x.ledger, ease(age / 1.4));
    if (age <= 2.8) return lerp(x.ledger, x.client, ease((age - 1.4) / 1.4));
    return null;
  }
  return age <= 1.6 ? lerp(x.client, x.ledger, ease(age / 1.6)) : null;
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  particles: Particle[],
  now: number
): void {
  ctx.clearRect(0, 0, w, h);

  const cy = h / 2 - 8;
  const x: Record<NodeName, number> = { client: PAD, gateway: w / 2, ledger: w - PAD };
  const names: NodeName[] = ['client', 'gateway', 'ledger'];
  const labels: Record<NodeName, string> = { client: 'Client', gateway: 'API Gateway', ledger: 'Ledger' };

  // Har node ki glow, particles ke pahunchne ke hisaab se
  const glow: Record<NodeName, { amount: number; color: string }> = {
    client: { amount: 0, color: '' },
    gateway: { amount: 0, color: '' },
    ledger: { amount: 0, color: '' },
  };
  for (const p of particles) {
    const age = now - p.bornAt;
    for (const a of arrivals(p.status)) {
      const d = age - a.at;
      if (d >= 0 && d < GLOW_DURATION) {
        const amount = 1 - d / GLOW_DURATION;
        if (amount > glow[a.node].amount) glow[a.node] = { amount, color: COLORS[p.status] };
      }
    }
  }

  // Raasta
  ctx.save();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(x.client, cy);
  ctx.lineTo(x.ledger, cy);
  ctx.stroke();
  ctx.restore();

  // Nodes aur labels
  for (const name of names) {
    const g = glow[name];
    ctx.save();
    if (g.amount > 0) {
      ctx.shadowColor = g.color;
      ctx.shadowBlur = 24 * g.amount;
    }
    ctx.beginPath();
    ctx.arc(x[name], cy, NODE_R, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = g.amount > 0 ? g.color : '#475569';
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(labels[name], x[name], cy + NODE_R + 10);
  }

  // Particles
  for (const p of particles) {
    const age = now - p.bornAt;
    if (age < 0) continue; // abhi spawn nahi hua (delay)
    const color = COLORS[p.status];

    // Pahunchne par ripple
    for (const a of arrivals(p.status)) {
      const d = age - a.at;
      if (d > 0 && d < RING_DURATION) {
        const t = d / RING_DURATION;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x[a.node], cy, NODE_R + t * 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Peeche trail aur aage ka dot
    const TRAIL = 6;
    for (let k = TRAIL; k >= 0; k--) {
      const px = positionAt(p.status, age - k * 0.035, x);
      if (px === null) continue;
      ctx.save();
      ctx.globalAlpha = k === 0 ? 1 : (1 - k / (TRAIL + 1)) * 0.35;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, cy + p.jitter, k === 0 ? 6 : 5 - k * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}