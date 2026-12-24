// What fills a city's streets (#8279): what hangs over them, what lies at your feet, what stands in the middle distance,
// who is at work, who hurries home, and the one thing that is wrong after dark. Each city has a kit (KITS) of its own
// things; `lifeOf` lays them out along the rounds people walk (city-plans.ts `walks`), the same way every time, never in a
// doorway, on a round, by one of the six or shutting a way through (test/city-life.test.ts). No three.js and no DOM:
// city-life-view.ts draws it, cities.ts `blocked` walks you round what is solid.
import { mulberry32 } from "@rustybuns/util";
import type { Building, City, Floor, P3, Plan, Spot3 } from "./cities.ts";

/** Strung overhead between two walls, or a wall and a post. */
export type SpanKind = "wash" | "black-wash" | "quilts" | "flags" | "signal" | "papel" | "bulbs" | "lanterns" | "wire" | "nets" | "fish" | "ropes" | "herbs";
/** Lying or standing at your feet: you walk past or over it. */
export type FootKind = "puddle" | "rut" | "drift" | "chalk" | "loose-board" | "bucket" | "rope" | "basket" | "pots" | "bottles" | "papers" | "trap" | "floats" | "axe" | "stump" | "fern" | "mushrooms" | "coal" | "lamp-row" | "boots" | "can" | "tyre" | "lizard-box" | "stones" | "geodes" | "marigolds" | "candle" | "jug" | "oar" | "shells" | "dog" | "cat" | "hen";
/** In the middle distance, and solid. */
export type MidKind = "handcart" | "barrow" | "sawhorse" | "ladder" | "net-rack" | "traps" | "trestle" | "brazier" | "coal-heap" | "sawbuck" | "grindstone" | "upturned" | "anchor" | "winch" | "spool" | "jalopy" | "cooler" | "goat-pen" | "gumbo" | "quilt-frame" | "oven" | "flower-cart" | "telescope" | "notice" | "bike" | "drum" | "loom" | "tins";
/** Riding on the water beside a walk too narrow to stand anything on. */
export type AfloatKind = "raft" | "skiff" | "buoy";
/** What someone's hands are doing. */
export type Act = "saw" | "hammer" | "stir" | "reach" | "mend" | "shovel" | "wait";
export type ReactKind = "birds" | "shutter" | "radio" | "dart";
/** What is wrong once it is dark: it points at what lives out there. */
export type WrongKind = "hoofprints" | "moths" | "ox-prints" | "bare-prints" | "wake" | "goats" | "pennies" | "dogs" | "hand-prints";

export interface Span { kind: SpanKind; a: P3; b: P3; /** Held up by a post at this end. */ posts: readonly [boolean, boolean]; sag: number; /** The floor under each end. */ feet: readonly [number, number] }
export interface Put { kind: FootKind | MidKind | AfloatKind; x: number; y: number; z: number; yaw: number; /** Which way the street runs past it. */ along: number }
export interface Worker extends P3 { act: Act; yaw: number; seed: number }
export interface React extends P3 { kind: ReactKind; yaw: number; /** Which birds, or what darts off, and where to. */ what: string; to: P3 }
export interface Solid extends P3 { r: number }
export interface Life { spans: Span[]; feet: Put[]; mids: Put[]; afloat: Put[]; workers: Worker[]; reacts: React[]; solids: Solid[]; wrong: WrongKind }

/** How wide each solid thing is to walk into. */
const WIDE: Record<MidKind, number> = { handcart: 1, barrow: 0.7, sawhorse: 0.9, ladder: 0.5, "net-rack": 1.1, traps: 0.8, trestle: 1, brazier: 0.45, "coal-heap": 1.1, sawbuck: 0.9, grindstone: 0.6, upturned: 1.5, anchor: 0.9, winch: 0.7, spool: 0.7, jalopy: 1.8, cooler: 0.6, "goat-pen": 1.9, gumbo: 0.6, "quilt-frame": 1, oven: 0.9, "flower-cart": 0.9, telescope: 0.4, notice: 0.7, bike: 0.7, drum: 0.4, loom: 0.8, tins: 0.6 };
/** The work done at each, and how far off its middle, on the side it faces, the worker stands. */
const WORK: Partial<Record<MidKind, readonly [Act, number]>> = { sawhorse: ["saw", 0.75], sawbuck: ["saw", 0.8], ladder: ["reach", 0.75], "net-rack": ["mend", 0.8], brazier: ["stir", 0.75], "coal-heap": ["shovel", 1.35], grindstone: ["mend", 0.75], upturned: ["hammer", 1.35], jalopy: ["mend", 2.45], gumbo: ["stir", 0.85], "quilt-frame": ["mend", 0.85], oven: ["stir", 1.15], "flower-cart": ["mend", 1.1], loom: ["mend", 0.85], traps: ["hammer", 1.05], trestle: ["mend", 0.95] };
const FAT: Partial<Record<FootKind, number>> = { puddle: 0.9, rut: 0.9, drift: 0.9, chalk: 1, dog: 0.55, basket: 0.4, marigolds: 0.5, papers: 0.5, "lamp-row": 0.5 };

const POLES = 9; // metres from one pole beside a road to the next
const HANGS = new Set<SpanKind>(["wash", "black-wash", "quilts"]);
interface Kit { over: SpanKind[]; feet: FootKind[]; step: FootKind[]; mids: MidKind[]; /** At work by day, one at each. */ work: MidKind[]; birds: string; dart: string; radio: boolean; shutter: boolean; wrong: WrongKind; /** The furthest a line is strung. */ reach?: number }
const KITS: Record<number, Kit | undefined> = {
  1: { over: ["flags", "nets", "bulbs", "wash"], feet: ["drift", "shells", "rope", "dog", "floats", "puddle", "basket", "bucket", "papers", "trap"], step: ["bucket", "shells"], mids: ["traps", "handcart", "drum", "bike", "notice", "anchor", "tins"], work: ["upturned", "net-rack", "ladder"], birds: "gull", dart: "cat", radio: true, shutter: true, wrong: "hoofprints" },
  2: { over: ["black-wash", "wire", "black-wash"], feet: ["coal", "puddle", "lamp-row", "rut", "boots", "cat", "bucket", "bottles", "hen", "drift"], step: ["boots", "bottles", "jug"], mids: ["barrow", "tins", "notice", "spool", "winch", "handcart"], work: ["coal-heap", "ladder", "trestle"], birds: "crow", dart: "cat", radio: false, shutter: true, wrong: "moths" },
  3: { over: ["ropes", "wash", "bulbs", "ropes"], feet: ["drift", "axe", "stump", "rut", "puddle", "rope", "boots", "dog", "bucket", "can"], step: ["boots", "rope"], mids: ["spool", "winch", "barrow", "trestle", "notice", "drum", "tins"], work: ["sawbuck", "grindstone", "brazier"], birds: "jay", dart: "squirrel", radio: true, shutter: false, wrong: "ox-prints" },
  4: { over: ["lanterns", "ropes", "herbs"], feet: ["fern", "mushrooms", "rope", "basket", "loose-board", "pots", "puddle", "cat", "boots", "bucket"], step: ["fern", "candle"], mids: ["spool", "notice", "trestle", "drum", "tins"], work: ["sawhorse", "loom", "ladder"], birds: "jay", dart: "squirrel", radio: false, shutter: true, wrong: "bare-prints" },
  5: { over: ["signal", "wire", "wash", "fish"], feet: ["puddle", "rope", "floats", "trap", "basket", "oar", "papers", "cat", "bottles", "bucket"], step: ["rope", "bucket"], mids: ["anchor", "winch", "traps", "handcart", "notice", "bike"], work: ["net-rack", "upturned", "brazier"], birds: "gull", dart: "cat", radio: false, shutter: true, wrong: "wake" },
  6: { over: ["wire", "bulbs", "flags"], feet: ["tyre", "can", "lizard-box", "drift", "stones", "papers", "bottles", "dog", "jug", "rut"], step: ["can", "bottles"], mids: ["cooler", "telescope", "tins", "goat-pen", "notice", "bike"], work: ["jalopy", "ladder", "trestle"], birds: "dove", dart: "lizard", radio: true, shutter: false, wrong: "goats", reach: 26 },
  7: { over: ["bulbs", "nets", "wash", "herbs"], feet: ["puddle", "trap", "loose-board", "bucket", "basket", "pots", "rope", "bottles", "dog", "jug"], step: ["bucket", "pots"], mids: ["traps", "drum", "net-rack", "cooler", "tins", "notice"], work: ["gumbo", "trestle", "sawhorse"], birds: "egret", dart: "frog", radio: true, shutter: false, wrong: "pennies" },
  8: { over: ["quilts", "flags", "herbs"], feet: ["geodes", "stones", "hen", "drift", "jug", "dog", "puddle", "basket", "pots", "lamp-row"], step: ["pots", "geodes"], mids: ["notice", "telescope", "barrow", "cooler", "drum", "bike"], work: ["quilt-frame", "grindstone", "ladder"], birds: "pigeon", dart: "cat", radio: false, shutter: true, wrong: "dogs" },
  9: { over: ["papel", "papel", "lanterns", "wash"], feet: ["marigolds", "puddle", "basket", "candle", "pots", "oar", "cat", "drift", "chalk", "hen"], step: ["marigolds", "candle"], mids: ["trestle", "drum", "handcart", "tins", "bike", "loom"], work: ["flower-cart", "oven", "upturned"], birds: "pigeon", dart: "cat", radio: false, shutter: true, wrong: "hand-prints" },
};

/** Where each city's wrong thing is: what walked through and which way, or where it lies. The street keeps clear of it. */
export const TRACKS: Partial<Record<WrongKind, { way: readonly Spot3[]; /** From one print to the next. */ stride: number; /** How wide it is. */ r: number }>> = {
  "hoofprints": { way: [[1.2, -13.5], [-0.6, -19], [-3.6, -23.6], [-5.94, -25.5]], stride: 0.62, r: 0.2 },
  "ox-prints": { way: [[-3.4, -16.6], [-3.8, -25.8]], stride: 8.6, r: 1.7 },
  "bare-prints": { way: [[13, -36.9, 5], [3.6, -34.6, 5], [-3, -32.6, 5], [-13, -36.2, 5]], stride: 1.45, r: 0.45 },
  "hand-prints": { way: [[-3.6, -37.6], [-3.4, -31], [-0.4, -24], [2.2, -17.5]], stride: 0.42, r: 0.2 },
  "dogs": { way: [[-9.4, -24.6], [-12.4, -23.4], [-15.2, -24.8], [-11, -21.4], [-14, -21]], stride: 0, r: 0.5 },
  "pennies": { way: [[-4.4, -20.4, 2], [-6.4, -20.9, 2]], stride: 1, r: 1.1 },
  "moths": { way: [[4.4, -8.2], [4.3, -8]], stride: 1, r: 1.2 },
};
/** Every print or place of a track, and which way it goes there. */
export function trackOf(kind: WrongKind): (P3 & { yaw: number })[] {
  const t = TRACKS[kind], out: (P3 & { yaw: number })[] = [];
  if (!t) return out;
  if (!t.stride) return t.way.map(([x, z, y = 0]) => ({ x, y, z, yaw: 0 }));
  let left = 0;
  for (let i = 1; i < t.way.length; i++) {
    const a = t.way[i - 1]!, b = t.way[i]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    let s = left;
    for (; s <= d; s += t.stride) out.push({ x: a[0] + ((b[0] - a[0]) * s) / d, y: a[2] ?? 0, z: a[1] + ((b[1] - a[1]) * s) / d, yaw });
    left = s - d;
  }
  return out;
}

/** What `lifeOf` asks of the plan (cities.ts), before anything of its own stands in it. */
export interface Walk { standY(p: Plan, x: number, z: number, y: number): number | null; blocked(p: Plan, x: number, y: number, z: number, pad: number): boolean; footprint(b: Building): { x0: number; x1: number; z0: number; z1: number } }
interface Point extends P3 { dx: number; dz: number }

/** Every metre of every round, with which way it runs. */
export function rounds(p: Plan): Point[][] {
  const h = ([, , y = 0]: Spot3) => y;
  return p.walks.map((w) => w.slice(1).flatMap((b, i) => {
    const a = w[i]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d));
    return Array.from({ length: n }, (_, k) => { const u = (k + 0.5) / n; return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, y: h(a) + (h(b) - h(a)) * u, dx: (b[0] - a[0]) / d, dz: (b[1] - a[1]) / d }; });
  }));
}
/** How far (x, z) is from the nearest round at that height. */
function offRounds(p: Plan, x: number, y: number, z: number) {
  let best = Infinity;
  for (const w of p.walks) for (let i = 1; i < w.length; i++) {
    const a = w[i - 1]!, b = w[i]!, ex = b[0] - a[0], ez = b[1] - a[1], u = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    if (Math.abs((a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * u - y) < 2.2) best = Math.min(best, Math.hypot(a[0] + ex * u - x, a[1] + ez * u - z));
  }
  return best;
}
/** How far (x, z) is from under a line overhead. */
export function offSpan(s: Pick<Span, "a" | "b">, x: number, z: number) {
  const ex = s.b.x - s.a.x, ez = s.b.z - s.a.z, u = Math.min(1, Math.max(0, ((x - s.a.x) * ex + (z - s.a.z) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(s.a.x + ex * u - x, s.a.z + ez * u - z);
}
const slope = (f: Floor, x: number, z: number) => f.to !== undefined && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1;
const FRONT = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] } as const;

/** City n's streets filled: worked out once from its plan, the same every time. */
export function layOut(n: number, p: Plan, on: Walk): Life {
  const kit = KITS[n], life: Life = { spans: [], feet: [], mids: [], afloat: [], workers: [], reacts: [], solids: [], wrong: kit?.wrong ?? "dogs" };
  if (!kit) return life;
  const r = mulberry32(n * 7919 + 3), paths = rounds(p), all = paths.flat();
  const taken: Solid[] = trackOf(kit.wrong).map((q) => ({ x: q.x, y: q.y, z: q.z, r: TRACKS[kit.wrong]!.r })), put3 = ([x, z, y = 0]: Spot3): P3 => ({ x, y, z });
  const folk = Object.values(p.people).flatMap((q) => [put3(q.day), put3(q.night)]), pairs = [...p.pairs.day, ...p.pairs.night].map(put3);
  const doors = p.buildings.map((b): P3 => { const [fx, fz] = FRONT[b.face], d = b.d / 2 + 1.1, side = b.sign ? 0 : -b.w * 0.22; return { x: b.x + fx * d + fz * side, y: b.y, z: b.z + fz * d - fx * side }; });
  const near = (l: readonly P3[], x: number, y: number, z: number, d: number) => l.some((q) => Math.abs(q.y - y) < 2 && Math.hypot(q.x - x, q.z - z) < d);
  /** Whether (x, z) and `rad` metres round it is one level floor. */
  const level = (x: number, y: number, z: number, rad: number) => { for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI * 2, q = i === 8 ? 0 : rad, h = on.standY(p, x + Math.cos(a) * q, z + Math.sin(a) * q, y); if (h === null || Math.abs(h - y) > 0.02) return false; } return true; };
  // a road is for driving on: nothing stands or lies on the asphalt but what the wind puts there
  const roads = p.floors.filter((f) => f.mat === "asphalt"), onRoad = (x: number, y: number, z: number, rad: number) => roads.some((f) => Math.abs(f.y - y) < 1 && x > f.x0 - rad && x < f.x1 + rad && z > f.z0 - rad && z < f.z1 + rad);
  function free(x: number, y: number, z: number, rad: number, solid: boolean, blown = false) {
    if (!blown && onRoad(x, y, z, rad)) return false;
    if (!level(x, y, z, rad + 0.05) || on.blocked(p, x, y, z, rad + 0.05)) return false;
    if (taken.some((o) => Math.abs(o.y - y) < 2 && Math.hypot(o.x - x, o.z - z) < o.r + rad + 0.2)) return false;
    if (near(folk, x, y, z, rad + 0.9) || near(pairs, x, y, z, rad + 1.1) || near(doors, x, y, z, rad + 0.75)) return false;
    if (p.things.some((t) => t.kind === "bench" && Math.abs(t.y - y) < 2 && Math.hypot(t.x - x, t.z - z) < rad + 1)) return false;
    // a shop's goods stand out from its front
    if (p.buildings.some((b) => { const f = on.footprint(b); return b.sign && Math.abs(b.y - y) < 2 && x > f.x0 - 1 - rad && x < f.x1 + 1 + rad && z > f.z0 - 1 - rad && z < f.z1 + 1 + rad; })) return false;
    // nothing solid on a round, in the gate, or at the foot or head of a stair
    if (solid && (offRounds(p, x, y, z) < rad + 1.05 || (Math.abs(x) < 3.4 && z > -7) || p.floors.some((f) => f.to !== undefined && x > f.x0 - rad - 1 && x < f.x1 + rad + 1 && z > f.z0 - rad - 1 && z < f.z1 + rad + 1))) return false;
    return true;
  }
  const take = (x: number, y: number, z: number, rad: number, solid: boolean) => { taken.push({ x, y, z, r: rad }); if (solid) life.solids.push({ x, y, z, r: rad }); };
  /** A spot beside `at`, `from` to `to` metres off the round, or null. */
  function beside(at: Point, from: number, to: number, slip: number, tries: number, ok: (x: number, z: number) => boolean) {
    for (let i = 0; i < tries; i++) {
      const off = (from + (to - from) * r()) * (r() < 0.5 ? -1 : 1), s = (r() - 0.5) * 2 * slip, x = at.x + at.dx * s - at.dz * off, z = at.z + at.dz * s + at.dx * off;
      if (ok(x, z)) return { x, z };
    }
    return null;
  }
  // along a road: a line of tall poles on each kerb with the wires down it, and lights and flags across from pole to pole
  for (const f of roads) {
    // a parked car is longer than the round it is walked into
    for (const t of p.things) if (t.kind === "cart") taken.push({ x: t.x, y: t.y, z: t.z, r: 2.3 });
    const row = [f.x0 - 0.75, f.x1 + 0.75].map((x) => {
      const poles: P3[] = [];
      for (let z0 = f.z1 - 10; z0 > f.z0 + 2; z0 -= POLES) for (const slip of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
        // a deck over the road has its own headroom to keep
        const z = z0 + slip; if (p.floors.some((q) => q.posts && z > q.z0 - 1.6 && z < q.z1 + 1.6 && x > q.x0 && x < q.x1) || !free(x, f.y, z, 0.15, true)) continue;
        poles.push({ x, y: f.y + 6.9, z }); take(x, f.y, z, 0.15, true); break;
      }
      poles.slice(1).forEach((b, i) => life.spans.push({ kind: "wire", a: poles[i]!, b, posts: [true, i === poles.length - 2], sag: 0.35, feet: [f.y, f.y] }));
      return poles;
    });
    const over = kit.over.filter((k) => k !== "wire");
    row[0]!.forEach((a, i) => { const b = row[1]!.find((q) => Math.abs(q.z - a.z) < 3); if (b) life.spans.push({ kind: over[i % over.length]!, a: { ...a, y: f.y + 5.3 }, b: { ...b, y: f.y + 5.3 }, posts: [false, false], sag: 0.6, feet: [f.y, f.y] }); });
  }
  const flat = (q: Point) => !p.floors.some((f) => slope(f, q.x, q.z) && level(q.x, q.y, q.z, 0.3) === false);
  const spots = all.filter((q) => flat(q) && on.standY(p, q.x, q.z, q.y) !== null);

  // the ones at work first, each where there is room for them: where you see them soonest
  kit.work.forEach((kind, i) => {
    const [act, out] = WORK[kind] ?? ["mend", 0.9], rad = WIDE[kind], tries = spots.filter((_, k) => k % 3 === 0);
    const start = Math.floor((tries.length * i * 0.27)) % tries.length;
    for (let k = 0; k < tries.length; k++) {
      const at = tries[(start + k) % tries.length]!;
      let yaw = 0, job: P3 | null = null;
      const c = beside(at, rad + 1.1, rad + 5.5, 1.2, 14, (x, z) => {
        if (!free(x, at.y, z, rad, true) || life.workers.some((w) => Math.hypot(w.x - x, w.z - z) < 13)) return false;
        for (let a = 0; a < 8; a++) {
          const turn = Math.atan2(at.x - x, at.z - z) + (a * Math.PI) / 4, wx = x + Math.sin(turn) * out, wz = z + Math.cos(turn) * out;
          if (free(wx, at.y, wz, 0.3, false) && offRounds(p, wx, at.y, wz) > 0.95) { yaw = turn; job = { x: wx, y: at.y, z: wz }; return true; }
        }
        return false;
      });
      if (!c || !job) continue;
      take(c.x, at.y, c.z, rad, true); taken.push({ ...(job as P3), r: 0.45 });
      life.mids.push({ kind, x: c.x, y: at.y, z: c.z, yaw, along: Math.atan2(at.dx, at.dz) });
      life.workers.push({ ...(job as P3), act, yaw: yaw + Math.PI, seed: n * 57 + i });
      break;
    }
  });
  // a line of three at a stall
  for (const t of p.things.filter((q) => q.kind === "stall")) {
    const line = [1.75, 2.65, 3.6].map((d, i) => ({ x: t.x + Math.sin(t.yaw) * d + Math.cos(t.yaw) * (i - 1) * 0.14, y: t.y, z: t.z + Math.cos(t.yaw) * d - Math.sin(t.yaw) * (i - 1) * 0.14 }));
    if (!line.every((q) => free(q.x, q.y, q.z, 0.25, false) && offRounds(p, q.x, q.y, q.z) > 0.95)) continue;
    line.forEach((q, i) => { taken.push({ ...q, r: 0.4 }); life.workers.push({ ...q, act: "wait", yaw: t.yaw + Math.PI, seed: n * 57 + 10 + i }); });
    break;
  }
  // the small lives: birds on the ground, something that darts off, a radio, a shutter
  const react = (kind: ReactKind, what: string, rad: number, k: number) => {
    for (let j = 0; j < spots.length; j++) {
      const at = spots[(Math.floor(spots.length * k) + j * 5) % spots.length]!, c = beside(at, 1.1, 5.5, 1, 8, (x, z) => free(x, at.y, z, rad, false) && !life.reacts.some((o) => Math.hypot(o.x - x, o.z - z) < 9));
      if (!c) continue;
      // away from the round, to the far side of whatever is there
      const a = Math.atan2(c.x - at.x, c.z - at.z), to = { x: c.x + Math.sin(a) * 9, y: at.y, z: c.z + Math.cos(a) * 9 };
      taken.push({ x: c.x, y: at.y, z: c.z, r: rad }); life.reacts.push({ kind, what, x: c.x, y: at.y, z: c.z, yaw: a, to }); return;
    }
  };
  react("birds", kit.birds, 1.3, 0.12); react("dart", kit.dart, 0.4, 0.3);
  if (kit.radio) react("radio", "radio", 0.4, 0.55); else react("birds", kit.birds, 1.3, 0.62);
  if (kit.shutter) {
    // the middle window upstairs, over a shop: the one city-view.ts leaves out
    const b = p.buildings.filter((q) => q.sign && q.h > 5).map((q) => ({ q, d: Math.min(...all.map((s) => Math.hypot(s.x - q.x, s.z - q.z) + Math.abs(s.y - q.y))) })).sort((x, y) => x.d - y.d)[1]?.q;
    if (b) { const [fx, fz] = FRONT[b.face], d = b.d / 2, at = { x: b.x + fx * d, y: b.y + b.h - 1.45, z: b.z + fz * d }; life.reacts.push({ kind: "shutter", what: "shutter", ...at, yaw: Math.atan2(fx, fz), to: at }); }
  }

  // the middle distance: something with a shape every eight metres or so
  let m = 0;
  for (const w of paths) for (let i = 2; i < w.length; i += 7) {
    const at = w[i]!, had = life.mids.length; if (!flat(at)) continue;
    for (let t = 0; t < kit.mids.length; t++) {
      const kind = kit.mids[(m + t) % kit.mids.length]!, rad = WIDE[kind];
      const c = beside(at, rad + 1.1, 8, 3.5, 26, (x, z) => free(x, at.y, z, rad, true) && !life.mids.some((o) => o.kind === kind && Math.hypot(o.x - x, o.z - z) < 16));
      if (!c) continue;
      m += t + 1; take(c.x, at.y, c.z, rad, true);
      life.mids.push({ kind, x: c.x, y: at.y, z: c.z, yaw: Math.atan2(at.x - c.x, at.z - c.z) + (r() - 0.5) * 0.8, along: Math.atan2(at.dx, at.dz) }); break;
    }
    // no room on the walk: on the water beside it
    const wet = (x: number, z: number) => p.floors.every((f) => x < f.x0 - 1.8 || x > f.x1 + 1.8 || z < f.z0 - 1.8 || z > f.z1 + 1.8) && p.land.every((f) => x < f.x0 - 1 || x > f.x1 + 1 || z < f.z0 - 1 || z > f.z1 + 1) && !on.blocked(p, x, p.water!, z, 2.2) && p.things.every((q) => Math.hypot(q.x - x, q.z - z) > 4) && life.afloat.every((q) => Math.hypot(q.x - x, q.z - z) > 7);
    const c = p.water !== undefined && life.mids.length === had && beside(at, 3.5, 9, 3, 30, wet);
    if (c) life.afloat.push({ kind: (["raft", "buoy", "skiff"] as const)[life.afloat.length % 3]!, x: c.x, y: p.water!, z: c.z, yaw: r() * 6, along: 0 });
  }

  // overhead: from wall to wall across the way, or a post where there is no wall
  const reach = kit.reach ?? 15, trunks = [...p.things.filter((t) => t.kind === "bigtree").map((t) => ({ x: t.x, z: t.z, r: 1.3 * t.s })), ...(p.landmark.kind === "elder" ? [{ x: p.landmark.x, z: p.landmark.z, r: 2.6 }] : [])];
  function end(q: Point, ux: number, uz: number, up: number): (P3 & { post: boolean; foot: number }) | null {
    for (let d = 1.2; d < reach; d += 0.2) {
      const x = q.x + ux * d, z = q.z + uz * d;
      if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.r)) return { x, y: q.y + up, z, post: false, foot: q.y };
      const b = p.buildings.find((o) => { const f = on.footprint(o); return x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && o.y <= q.y + up && o.y + o.h > q.y + 3.5; });
      if (b) return { x, y: Math.min(q.y + up, b.y + b.h - 0.25), z, post: false, foot: q.y };
    }
    for (let d = 9.6; d > 0.85; d -= 0.05) {
      const x = q.x + ux * d, z = q.z + uz * d;
      const foot = on.standY(p, x, z, q.y);
      if (foot === null || on.blocked(p, x, foot, z, 0.15)) continue;
      // on a stair, only at its very edge
      if (level(q.x, q.y, q.z, 0.3) ? foot === q.y && free(x, q.y, z, 0.12, true) : on.standY(p, x + ux * 0.3, z + uz * 0.3, foot) === null) return { x, y: q.y + up, z, post: true, foot };
    }
    return null;
  }
  let o = 0;
  for (const w of paths) for (let i = 3; i < w.length; i++) {
    const q = w[i]!;
    if (life.spans.some((s) => Math.abs(s.a.y - q.y - 4.5) < 2.5 && offSpan(s, q.x, q.z) < 5.4)) continue;
    for (const turn of [0, 0.2, -0.2, 0.4, -0.4, 0.7, -0.7, 1, -1]) {
      const c = Math.cos(turn), s = Math.sin(turn), ux = -q.dz * c - q.dx * s, uz = q.dx * c - q.dz * s, up = 4.8 + r() * 0.5, a = end(q, ux, uz, up), b = end(q, -ux, -uz, up);
      if (!a || !b) continue;
      const len = Math.hypot(a.x - b.x, a.z - b.z), sag = 0.2 + len * 0.028;
      if (len < 2.4) continue;
      // clear of every wall between, and of anyone walking a higher deck or a stair under it
      let clear = true;
      for (let u = 0.08; u < 0.93 && clear; u += 0.07) {
        const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, h = a.y + (b.y - a.y) * u - sag;
        if (on.blocked(p, x, h - 1, z, 0.1) && !on.blocked(p, x, q.y, z, 0.1)) clear = false;
        for (const f of p.floors) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) { const e = f.to === undefined ? f.y : f.y + (f.to - f.y) * (f.along === "x" ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0)); if (e > h - 2.7 && e < h + 0.8) clear = false; }
      }
      if (!clear) continue;
      for (const e of [a, b]) if (e.post) take(e.x, e.foot, e.z, 0.12, true);
      // washing hangs a metre down: only from a line high enough to walk and look under
      let kind = kit.over[o++ % kit.over.length]!;
      if (HANGS.has(kind) && Math.min(a.y, b.y) - sag - q.y < 4.2) kind = kit.over.find((h) => !HANGS.has(h)) ?? kind;
      life.spans.push({ kind, a: { x: a.x, y: a.y, z: a.z }, b: { x: b.x, y: b.y, z: b.z }, posts: [a.post, b.post], sag, feet: [a.foot, b.foot] });
      break;
    }
  }

  const bareEarth = (x: number, z: number, y: number) => p.floors.some((f) => (f.mat === "dirt" || f.mat === "sand") && Math.abs(f.y - y) < 0.1 && x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1);
  // at your feet, last, in whatever room is left: a step or two apart
  let k = 0;
  for (const w of paths) for (let i = 1; i < w.length; i += 2) {
    const at = w[i]!, ramp = flat(at) ? undefined : p.floors.find((f) => slope(f, at.x, at.z));
    if (ramp) {
      // on a stair: on the tread, at the side
      if (i % 4 !== 1) continue;
      const alongX = ramp.along === "x", run = alongX ? ramp.x1 - ramp.x0 : ramp.z1 - ramp.z0, steps = Math.max(3, Math.round(Math.abs(ramp.to! - ramp.y) / 0.2)), tread = Math.min(steps - 1, Math.floor(((alongX ? at.x - ramp.x0 : at.z - ramp.z0) / run) * steps)), u = (tread + 0.5) / steps, side = i % 8 === 1;
      const x = alongX ? ramp.x0 + run * u : side ? ramp.x0 + 0.35 : ramp.x1 - 0.35, z = alongX ? (side ? ramp.z0 + 0.35 : ramp.z1 - 0.35) : ramp.z0 + run * u;
      life.feet.push({ kind: kit.step[k++ % kit.step.length]!, x, y: ramp.y + (ramp.to! - ramp.y) * u, z, yaw: r() * 6, along: 0 });
      continue;
    }
    for (let t = 0; t < 4; t++) {
      const kind = onRoad(at.x, at.y, at.z, 0) ? "drift" : kit.feet[(k + t) % kit.feet.length]!, rad = FAT[kind] ?? 0.32, under = kind === "puddle" || kind === "drift" || kind === "chalk" || kind === "rut";
      const c = beside(at, under ? 0.2 : 0.95, 5.5, 1, 14, (x, z) => free(x, at.y, z, rad, false, kind === "drift") && (under || offRounds(p, x, at.y, z) > rad + 0.75) && (kind !== "rut" || bareEarth(x, z, at.y)));
      if (!c) continue;
      k += t + 1; taken.push({ x: c.x, y: at.y, z: c.z, r: rad });
      life.feet.push({ kind, x: c.x, y: at.y, z: c.z, yaw: under ? Math.atan2(at.dx, at.dz) : r() * Math.PI * 2, along: Math.atan2(at.dx, at.dz) }); break;
    }
  }
  return life;
}

/** The three who hurry home after dark, `t` seconds in: up and down a round at nearly a run, stopping now and then to look
 *  behind them. The same for everyone who shares the clock. */
export function hurrying(c: City, t: number): (P3 & { id: number; yaw: number; speed: number })[] {
  return c.plan.walks.slice(0, 3).map((w, i) => {
    const back = i % 2 === 1, line = back ? w.toReversed() : w, legs = line.slice(1).map((b, j) => ({ a: line[j]!, b, d: Math.hypot(b[0] - line[j]![0], b[1] - line[j]![1]) }));
    const v = 2.35 + i * 0.2, whole = legs.reduce((s, l) => s + l.d, 0), STOP = 1.3, EVERY = 9; // seconds: a look back, and the run between two
    const beat = (t + i * 5.3) % (EVERY + STOP), runs = Math.floor((t + i * 5.3) / (EVERY + STOP)) * EVERY + Math.min(beat, EVERY), looks = beat > EVERY;
    let s = (runs * v + i * 23) % (whole * 2), home = false;
    if (s > whole) { s = whole * 2 - s; home = true; }
    for (const l of legs) {
      if (s <= l.d) {
        const u = s / l.d, yaw = Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]) + (home ? Math.PI : 0), ay = l.a[2] ?? 0;
        return { id: i, x: l.a[0] + (l.b[0] - l.a[0]) * u, y: ay + ((l.b[2] ?? 0) - ay) * u, z: l.a[1] + (l.b[1] - l.a[1]) * u, yaw: looks ? yaw + Math.PI * 0.85 : yaw, speed: looks ? 0 : v };
      }
      s -= l.d;
    }
    const e = line.at(-1)!; return { id: i, x: e[0], y: e[2] ?? 0, z: e[1], yaw: 0, speed: 0 };
  });
}
