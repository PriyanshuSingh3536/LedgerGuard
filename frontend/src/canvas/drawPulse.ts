export type TxStatus = 'success' | 'failed' | 'rolled_back';

export type PulseStatus = TxStatus | 'unknown';
type NodeName = 'client' | 'gateway' | 'ledger';

export interface Particle {
  id: number;
  status: PulseStatus;
  bornAt: number; // seconds
  jitter: number; // px offset so dots don't overlap
}

// Canvas can't read Tailwind classes, so these are hex copies of the theme colors.
export const COLORS: Record<PulseStatus, string> = {
  success: '#1f5c4d',
  failed: '#a3303c',
  rolled_back: '#85560a',
  unknown: '#4a5a70',
};

const NODE_R = 14;
const PAD = 64;
const RING_DURATION = 0.7;
const GLOW_DURATION = 0.6;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// How long a particle lives, in seconds
export function lifespan(status: PulseStatus): number {
  if (status === 'failed') return 1.5;
  if (status === 'rolled_back') return 3.0;
  return 2.3;
}

// When it reaches each node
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

// x position, or null once it should be hidden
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

  // Nodes glow as particles arrive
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

  // Path
  ctx.save();
  ctx.strokeStyle = '#9fb0a0';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(x.client, cy);
  ctx.lineTo(x.ledger, cy);
  ctx.stroke();
  ctx.restore();

  // Nodes and labels
  for (const name of names) {
    const g = glow[name];
    ctx.save();
    if (g.amount > 0) {
      ctx.shadowColor = g.color;
      ctx.shadowBlur = 24 * g.amount;
    }
    ctx.beginPath();
    ctx.arc(x[name], cy, NODE_R, 0, Math.PI * 2);
    ctx.fillStyle = '#f8faf5';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = g.amount > 0 ? g.color : '#9fb0a0';
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#4a5a70';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(labels[name], x[name], cy + NODE_R + 10);
  }

  // Particles
  for (const p of particles) {
    const age = now - p.bornAt;
    if (age < 0) continue; // not spawned yet
    const color = COLORS[p.status];

    // Ripple on arrival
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

    // Trail, then the leading dot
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