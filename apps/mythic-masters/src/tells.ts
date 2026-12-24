// The marks that say what a jab is worth right now (#8255), by shape before colour: a fist barred over a swing a jab
// glances off, the same fist in a burst over a wind-up a jab stops, and stars round the head of a body that can't
// answer. Drawn over everything, so they read from behind your own beast too. Looks only: the sim decides (`poise`, `open`).
import * as THREE from "three";
import { poise, swingOf, type Fighter } from "./sim.ts";

export type Tell = "armour" | "breakable" | "open" | "spent";
/** A swing with fewer frames of recovery left than this is as good as over: no mark for it. */
const SPENT = 8;
/** What a fighter shows this tick: wide `open` off a perfect dodge or guard, or `spent` in a big swing's own recovery. */
export function tellOf(f: Fighter): Tell | null {
  if (f.down) return null;
  if (f.open > 0) return "open";
  if (f.state !== "attack" || !f.act || f.act.move.slot === "light") return null;
  const fr = swingOf(f), left = fr.startup + fr.active + fr.recovery - f.t, p = poise(f);
  if (p === "armour") return "armour";
  if (p === "open") return f.t < fr.startup ? "breakable" : null;
  return p === null && f.t >= fr.startup + fr.active && left >= SPENT ? "spent" : null;
}

const smooth = (d: number) => Math.min(1, Math.max(0, 0.5 - d)); // a pixel distance to its coverage
type Dist = (x: number, y: number) => number;
/** A flat badge: each layer a shape in its colour with a dark rim, painted over the last. `dist` is a shape's edge distance
 * (inside is negative) over -1 to 1, y up. No canvas, so it builds anywhere. */
function badge(rim: number, ...layers: [Dist, number][]): THREE.Texture {
  const N = 128, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    for (const [dist, color] of layers) {
      const d = dist(((x + 0.5) / N) * 2 - 1, ((y + 0.5) / N) * 2 - 1) * (N / 2), on = smooth(d), lit = smooth(d + rim * (N / 2));
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c]! * (1 - on) + on * (18 + (((color >> (16 - 8 * c)) & 255) - 18) * lit));
      data[i + 3] = Math.max(data[i + 3]!, Math.round(255 * on));
    }
  }
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** A box with round corners, `w` by `h` from its middle. */
const box = (cx: number, cy: number, w: number, h: number, r: number): Dist => (x, y) => {
  const dx = Math.abs(x - cx) - w + r, dy = Math.abs(y - cy) - h + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
/** A clenched fist, knuckles up: the wrist, the four fingers, and the thumb across them. */
const fist = (k: number): [Dist, number][] => [
  box(0, -0.62 * k, 0.32 * k, 0.3 * k, 0.05), box(0, -0.12 * k, 0.6 * k, 0.4 * k, 0.16 * k),
  ...[-0.48, -0.16, 0.16, 0.48].map((x) => box(x * k, 0.26 * k, 0.17 * k, 0.4 * k, 0.13 * k)), box(-0.1 * k, -0.16 * k, 0.5 * k, 0.17 * k, 0.15 * k),
].map((d) => [d, 0xffffff]);
/** Rays round the fist: it lands. */
const burst: Dist = (x, y) => (Math.hypot(x, y) - (0.78 + 0.18 * Math.cos(Math.atan2(y, x) * 12))) * 0.5;
/** The "no" sign: a ring and a slash. */
const barred: Dist = (x, y) => Math.min(Math.abs(Math.hypot(x, y) - 0.82) - 0.14, Math.max(Math.abs(x + y) * Math.SQRT1_2 - 0.13, Math.hypot(x, y) - 0.8));
const star = (x: number, y: number) => {
  const step = (Math.PI * 2) / 5, a = Math.abs((((Math.atan2(x, y) + step / 2) % step) + step) % step - step / 2);
  const r = Math.hypot(x, y), px = r * Math.sin(a), py = r * Math.cos(a), tip = 0.9, ix = 0.42 * Math.sin(step / 2), iy = 0.42 * Math.cos(step / 2);
  return (px * (tip - iy) + (py - tip) * ix) / Math.hypot(tip - iy, ix); // the edge from a tip to the notch beside it
};
const MARK = {
  armour: badge(0.05, [(x, y) => Math.hypot(x, y) - 0.9, 0x5a2410], ...fist(0.72), [barred, 0xff9a1f]),
  breakable: badge(0.05, [burst, 0x2fae5a], ...fist(0.72)),
  star: badge(0.16, [star, 0xffe45c]),
};
const STARS: Record<Tell, number> = { armour: 0, breakable: 0, open: 5, spent: 3 };

interface Marks { fist: THREE.Sprite; stars: THREE.Sprite[] }
export class Tells {
  private readonly of: Marks[] = [];
  constructor(private readonly scene: THREE.Scene) {}

  private sprite(map: THREE.Texture) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, toneMapped: false, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 5;
    this.scene.add(s);
    return s;
  }

  draw(f: Fighter, i: number, tick: number) {
    const tell = tellOf(f);
    let w = this.of[i];
    if (!w) {
      if (!tell) return;
      w = this.of[i] = { fist: this.sprite(MARK.armour), stars: Array.from({ length: STARS.open }, () => this.sprite(MARK.star)) };
    }
    const shown = tell ? STARS[tell] : 0, size = Math.min(1.4, Math.max(0.85, f.b.height * 0.48)), top = f.pos.y + f.b.height;
    w.fist.visible = tell === "armour" || tell === "breakable";
    if (tell && w.fist.visible) {
      const mat = w.fist.material;
      mat.map = tell === "armour" ? MARK.armour : MARK.breakable;
      // barred, it sits still; open to a jab, it shakes
      mat.rotation = tell === "breakable" ? Math.sin(tick * 1.3) * 0.08 : 0;
      w.fist.scale.setScalar(size);
      w.fist.position.set(f.pos.x, top + size * 0.55, f.pos.z);
    }
    w.stars.forEach((s, k) => {
      s.visible = k < shown;
      if (!tell || !s.visible) return;
      const a = tick * 0.09 + (k / shown) * Math.PI * 2, r = size * 0.55;
      s.scale.setScalar(size * (tell === "open" ? 0.5 : 0.4));
      s.position.set(f.pos.x + Math.cos(a) * r, top + size * 0.1, f.pos.z + Math.sin(a) * r);
    });
  }

  clear() { for (const w of this.of) if (w) for (const s of [w.fist, ...w.stars]) s.visible = false; }
}
