// The ninja as a drawing: eleven points posed from how he moves, and the same points as a ragdoll when he dies.
import { at, type Body, type Point, type World } from "./sim.ts";

// 0 head, 1 neck, 2 hip, then knee and foot of each leg, elbow and hand of each arm.
const BONES = [[1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [1, 7], [7, 8], [1, 9], [9, 10]] as const;
const LINKS = [[0, 1], ...BONES, [0, 2]] as const;
type Joint = Point & { px: number; py: number };

const bend = (from: Point, a: number, b: number, l: number): [Point, Point] => {
  const mid = { x: from.x + Math.sin(a) * l, y: from.y + Math.cos(a) * l };
  return [mid, { x: mid.x + Math.sin(b) * l, y: mid.y + Math.cos(b) * l }];
};

/** The joints for a body facing `face` (1 right), `stride` being how far it has run, `hook` where its rope goes. */
export function pose(b: Body, face: number, stride: number, hook: Point | null): Point[] {
  const fast = Math.min(1, Math.abs(b.vx) / 3.5);
  let lean = fast * 0.35, legs: [number, number, number, number], arms: [number, number, number, number], low = 0;
  if (hook) { lean = Math.max(-0.7, Math.min(0.7, b.vx * 0.12 * face)); legs = [0.5, -0.5, 0.1, -0.9]; arms = [0, 0, -0.6, 0.2]; }
  else if (b.wall) { lean = -0.1; legs = [0.9 * b.wall * face, 0.1, 0.5 * b.wall * face, -0.6]; arms = [1.9 * b.wall * face, 2.3 * b.wall * face, 0.5, 1]; }
  else if (!b.ground) { const up = b.vy < 0; legs = up ? [1.1, -0.3, -0.3, -0.9] : [0.5, 0.1, -0.5, -0.7]; arms = up ? [1.9, 2.4, -0.9, -0.4] : [2.2, 2.6, -2.1, -2.5]; }
  else if (fast > 0.08) {
    const s = Math.sin(stride / 9), c = Math.cos(stride / 9);
    legs = [s * 0.95 * fast, s * 0.95 * fast - 0.5 * fast * (1 + c), -s * 0.95 * fast, -s * 0.95 * fast - 0.5 * fast * (1 - c)];
    arms = [-s * fast, -s * fast + 1.1, s * fast, s * fast + 1.1];
    low = Math.abs(c) * fast;
  } else { legs = [0.15, 0.1, -0.15, -0.2]; arms = [0.2, 0.35, -0.2, 0]; }
  const hip = { x: b.x, y: b.y + low }, neck = { x: hip.x + Math.sin(lean) * 8 * face, y: hip.y - Math.cos(lean) * 8 }, head = { x: neck.x + Math.sin(lean) * 3.5 * face, y: neck.y - 3.5 };
  const turn = (l: readonly [number, number, number, number], i: 0 | 2): [number, number] => [l[i] * face, l[i + 1]! * face];
  const near = bend(hip, ...turn(legs, 0), 4.6), far = bend(hip, ...turn(legs, 2), 4.6);
  let hand = bend(neck, ...turn(arms, 0), 4);
  if (hook) { const a = Math.atan2(hook.x - neck.x, hook.y - neck.y); hand = bend(neck, a, a, 4.4); }
  return [head, neck, hip, ...near, ...far, ...hand, ...bend(neck, ...turn(arms, 2), 4)].map((p) => ({ x: p.x, y: p.y }));
}

export function draw(g: CanvasRenderingContext2D, j: readonly Point[], ink: string, paper: string): void {
  g.lineCap = g.lineJoin = "round";
  for (const [color, more] of [[paper, 3.5], [ink, 0]] as const) {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2.3 + more;
    g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(j[a]!.x, j[a]!.y); g.lineTo(j[b]!.x, j[b]!.y); }
    g.stroke();
    g.beginPath();
    g.arc(j[0]!.x, j[0]!.y, 2.9 + more / 2, 0, 7);
    g.fill();
  }
}

/** A body gone limp, thrown with the speed it had. */
export function limp(j: readonly Point[], vx: number, vy: number): (w: World) => Point[] {
  const p: Joint[] = j.map((q) => ({ ...q, px: q.x - vx * (0.7 + Math.random() * 0.6), py: q.y - vy * 0.6 + 1.5 + Math.random() * 1.5 }));
  const long = LINKS.map(([a, b]) => Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y));
  return (w) => {
    for (const q of p) {
      const vx = (q.x - q.px) * 0.995, vy = (q.y - q.py) * 0.995 + 0.12;
      q.px = q.x; q.py = q.y;
      if (at(w, w.raw, q.x + vx, q.y) === 0) q.x += vx; else q.px = q.x + vx * 0.4;
      if (at(w, w.raw, q.x, q.y + vy) === 0) q.y += vy; else { q.py = q.y + vy * 0.3; q.px += (q.x - q.px) * 0.3; }
    }
    for (let k = 0; k < 4; k++) LINKS.forEach(([a, b], i) => {
      const s = p[a]!, t = p[b]!, dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1, f = (d - long[i]!) / d / 2;
      if (at(w, w.raw, s.x + dx * f, s.y + dy * f) === 0) { s.x += dx * f; s.y += dy * f; }
      if (at(w, w.raw, t.x - dx * f, t.y - dy * f) === 0) { t.x -= dx * f; t.y -= dy * f; }
    });
    return p;
  };
}
