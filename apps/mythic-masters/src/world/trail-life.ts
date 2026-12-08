// Life along a trail between its fights (#7207): deer and foxes at the tree line, a far shape that slips away when you
// come, smoke from somebody's campfire, a ranger's truck parked by the road, and litter worth a look. Each section's
// share comes from seed.ts `sectionLife`, and each thing's place from a hash along the section's stretch of the path,
// so the same journey looks the same every time and a test can walk up to any of it.
// Some of it answers you (`step`): a deer lifts its head and watches, then bolts; a fox trots after you a little way;
// a far shape turns and sinks out of sight. No three.js: trail-life-view.ts draws it.
import WORDS from "../../content/trail-life.json";
import { SECTIONS } from "../journey.ts";
import { inBuilding } from "./pines.ts";
import { hash, sectionLife } from "./seed.ts";
import { bandAt, pointAt, TRAILS, WORLD, type Trail } from "./trail.ts";
import { dry, ownerAt } from "./world.ts";

export type LifeKind = "deer" | "fox" | "shade" | "camp" | "truck" | "litter";
export const LIFE_KINDS: readonly LifeKind[] = ["deer", "fox", "shade", "camp", "truck", "litter"];

export interface Spot {
  /** `kind:region:section:j`, the same every journey. */
  id: string;
  kind: LifeKind;
  n: number;
  /** 0-based section. */
  k: number;
  x: number; z: number;
  /** Which way it faces: a truck along the road, the rest anywhere. */
  yaw: number;
}

/** Metres off the path, near and far, by kind: the tree line for deer, the road's verge for a truck. */
const OFF: Record<LifeKind, [number, number]> = { deer: [18, 34], fox: [10, 22], shade: [75, 115], camp: [22, 40], truck: [6, 7], litter: [2, 7] };
const SALT: Record<LifeKind, number> = { deer: 1, fox: 2, shade: 3, camp: 4, truck: 5, litter: 6 };

function placeOne(t: Trail, kind: LifeKind, k: number, j: number): Spot | undefined {
  // The path between two stones runs through two bands, so a few seeded tries along a stretch a little wider than the
  // section's, keeping the first that lands in it.
  const s0 = k === 0 ? 0 : t.stoneAt[k - 1]!, s1 = t.stoneAt[k]!, span = s1 - s0, [lo, hi] = OFF[kind];
  for (let a = 0; a < 8; a++) {
    const r = (s: number) => hash(t.n * 64 + k, j * 8 + a, SALT[kind] * 16 + s);
    const s = Math.max(0, Math.min(t.length, s0 - span * 0.3 + span * 1.3 * r(0))), p = pointAt(t, s), q = pointAt(t, s + 1);
    // Keep clear of the stones, where the keepers stand.
    if (t.stones.some((st) => Math.hypot(st.x - p.x, st.z - p.z) < 25)) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / d, nz = (q.x - p.x) / d;
    const off = lo + (hi - lo) * r(1), side = kind === "truck" ? 1 : r(2) < 0.5 ? -1 : 1;
    for (const sd of [side, -side]) {
      const x = p.x + nx * off * sd, z = p.z + nz * off * sd;
      // On its own region's dry ground, out of the buildings, inside its own section.
      if (ownerAt(x, z) !== t.n || !dry(WORLD, x, z) || inBuilding(x, z, 2) || bandAt(x, z) !== k + 1) continue;
      const yaw = kind === "truck" ? Math.atan2(q.z - p.z, q.x - p.x) : r(3) * Math.PI * 2;
      return { id: `${kind}:${t.n}:${k}:${j}`, kind, n: t.n, k, x, z, yaw };
    }
  }
  return undefined;
}

/** Everything that lives along region n's trail, section by section (the arena's own section is left to its mythic). */
export function trailLife(n: number): Spot[] {
  const t = TRAILS.get(n);
  if (!t) return [];
  const out: Spot[] = [];
  for (let k = 0; k < SECTIONS - 1; k++) {
    const share = sectionLife(n, k);
    for (const kind of LIFE_KINDS) for (let j = 0; j < share[kind]; j++) { const sp = placeOne(t, kind, k, j); if (sp) out.push(sp); }
  }
  return out;
}
const BY_REGION = new Map<number, Spot[]>();
/** trailLife, worked out once a region. */
export const lifeOf = (n: number) => BY_REGION.get(n) ?? (BY_REGION.set(n, trailLife(n)), BY_REGION.get(n)!);
/** The spots within `r` metres of (x, z) on the trails of the `open` regions. */
export function lifeNear(x: number, z: number, r: number, open: ReadonlySet<number>): Spot[] {
  const out: Spot[] = [];
  for (const n of TRAILS.keys()) if (open.has(n)) for (const sp of lifeOf(n)) if (Math.abs(sp.x - x) < r && Math.abs(sp.z - z) < r && Math.hypot(sp.x - x, sp.z - z) < r) out.push(sp);
  return out;
}

// --- how it answers you ---------------------------------------------------------------------------------------------
export const WATCH_R = 45;   // a deer or fox lifts its head and watches you
export const BOLT_R = 18;    // a deer bolts
export const FOX_BOLT_R = 5; // a fox that has trotted after you bolts only when you're right on it
export const FOX_GAP = 9, FOX_LEASH = 26; // a fox keeps this far behind you, and strays no further from home
export const SLIP_R = 70;    // a far shape turns away and sinks out of sight
export const BACK_R = 160;   // walk this far away and it's all back where it was
const RUN = 9, SLIP = 3.5, GONE_AFTER = 4;

export type Mode = "idle" | "watch" | "follow" | "flee" | "gone";
/** What one spot remembers between frames: when it fled and which way, and where a fox has got to. */
export interface Mem { mode: Mode; at: number; hx: number; hz: number; x: number; z: number }
export interface Pose { x: number; z: number; yaw: number; mode: Mode;
  /** 0 standing in full view, 1 out of sight (a far shape sinking, a deer over the rise). */
  gone: number }

/**
 * One frame of spot `sp` with you at `me` on the clock `t` (seconds). `mem` is its memory (made on first sight);
 * `still` (a scene playing) holds it as it is. True in `bolted` the frame a deer or fox takes off, and in `ran` the frame
 * any of them (a far shape too) starts to run: what a walking party hears (`hear`, #7219).
 */
export function step(sp: Spot, mem: Map<string, Mem>, me: { x: number; z: number }, t: number, dt: number, still = false): Pose & { bolted: boolean; ran: boolean } {
  let m = mem.get(sp.id);
  if (!m) { m = { mode: "idle", at: t, hx: 0, hz: 0, x: sp.x, z: sp.z }; mem.set(sp.id, m); }
  const d = Math.hypot(m.x - me.x, m.z - me.z), toMe = Math.atan2(me.z - m.z, me.x - m.x);
  let bolted = false, ran = false;
  const flee = (speed: number) => {
    ran = true;
    const ax = m!.x - me.x, az = m!.z - me.z, l = Math.hypot(ax, az) || 1;
    m!.mode = "flee"; m!.at = t; m!.hx = (ax / l) * speed; m!.hz = (az / l) * speed;
  };
  // Back where it was once you've gone far enough off and long enough ago.
  if ((m.mode === "flee" || m.mode === "gone") && Math.hypot(sp.x - me.x, sp.z - me.z) > BACK_R && t - m.at > GONE_AFTER) { m.mode = "idle"; m.x = sp.x; m.z = sp.z; }
  if (!still) switch (sp.kind) {
    case "deer":
      if (m.mode === "idle" || m.mode === "watch") { if (d < BOLT_R) { flee(RUN); bolted = true; } else m.mode = d < WATCH_R ? "watch" : "idle"; }
      break;
    case "fox":
      if (m.mode === "idle" || m.mode === "watch" || m.mode === "follow") {
        if (d < FOX_BOLT_R) { flee(RUN * 0.9); bolted = true; break; }
        m.mode = d < WATCH_R * 0.5 ? "follow" : d < WATCH_R ? "watch" : "idle";
        // Trotting after you: toward a spot FOX_GAP short of you, never past its leash; home again when you've gone.
        const gx = m.mode === "follow" ? me.x - Math.cos(toMe) * FOX_GAP : sp.x, gz = m.mode === "follow" ? me.z - Math.sin(toMe) * FOX_GAP : sp.z;
        const lx = gx - sp.x, lz = gz - sp.z, ll = Math.hypot(lx, lz), k = ll > FOX_LEASH ? FOX_LEASH / ll : 1;
        const tx = sp.x + lx * k, tz = sp.z + lz * k, mx = tx - m.x, mz = tz - m.z, ml = Math.hypot(mx, mz), go = Math.min(ml, 3.2 * dt);
        if (ml > 0.01) { m.x += (mx / ml) * go; m.z += (mz / ml) * go; }
      }
      break;
    case "shade":
      if (m.mode === "idle" || m.mode === "watch") { if (d < SLIP_R) flee(SLIP); else m.mode = d < SLIP_R * 2 ? "watch" : "idle"; }
      break;
    default: break;
  }
  if (m.mode === "flee" && !still) {
    m.x += m.hx * dt; m.z += m.hz * dt;
    if (t - m.at > GONE_AFTER) m.mode = "gone";
  }
  const run = Math.atan2(m.hz, m.hx);
  const yaw = m.mode === "flee" ? run : m.mode === "watch" || m.mode === "follow" ? toMe : sp.yaw;
  const gone = m.mode === "gone" ? 1 : m.mode === "flee" ? Math.min(1, (t - m.at) / GONE_AFTER) ** 2 : 0;
  return { x: m.x, z: m.z, yaw, mode: m.mode, gone, bolted, ran };
}

/** The trail thing with id `id` (`kind:region:section:j`), if there is one. */
export const spotById = (id: string): Spot | undefined => lifeOf(+id.split(":")[1]!).find((s) => s.id === id);
const SPEED: Partial<Record<LifeKind, number>> = { deer: RUN, fox: RUN * 0.9, shade: SLIP };
/** A friend scared `sp` off on heading `h` at `t`: it runs that way here too, unless it is already running or gone. True if it
 *  took off. */
export function hear(sp: Spot, mem: Map<string, Mem>, h: number, t: number): boolean {
  const speed = SPEED[sp.kind], m = mem.get(sp.id) ?? { mode: "idle" as Mode, at: t, hx: 0, hz: 0, x: sp.x, z: sp.z };
  if (!speed || m.mode === "flee" || m.mode === "gone") return false;
  Object.assign(m, { mode: "flee", at: t, hx: Math.cos(h) * speed, hz: Math.sin(h) * speed });
  mem.set(sp.id, m);
  return true;
}

/** What a piece of litter turns out to be when you walk up to it, by its id: the Book's words (content/trail-life.json, `bun run cms`). */
const FINDS: readonly string[] = WORDS.finds;
export const LOOK_R = 3.5;
export const findOf = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return FINDS[h % FINDS.length]!; };
