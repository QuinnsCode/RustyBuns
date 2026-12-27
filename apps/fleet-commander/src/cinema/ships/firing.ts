// What a gun does when it fires, as plain numbers any stage can draw: how far it is thrown back, where it lets its gas
// off and for how long, how the charge climbs the barrel, and what bursts from the end. All of it is worked out from the
// second asked for, so a held frame is always the same one. Metres of a full-size mount, in the frames of `guns.ts`.
import type { P } from "./kit.ts";
import type { Works } from "./specs.ts";

/** How hard each kicks. A cannon burns a charge, so it goes back the furthest and takes the turret with it; a rail throws a rod with magnets; plasma weighs next to nothing. */
const KICK: { readonly [W in Works]: { /** Metres back. */ back: number; /** How far the muzzle is thrown up, radians. */ rear: number; /** Seconds to run home. */ home: number } } = {
  heavy: { back: 46, rear: 0.035, home: 1.9 }, horn: { back: 150, rear: 0.03, home: 3.4 }, rail: { back: 24, rear: 0.012, home: 1.3 }, phase: { back: 5, rear: 0, home: 0.8 }, guard: { back: 2, rear: 0, home: 0.1 }, slag: { back: 11, rear: 0.018, home: 0.45 }, box: { back: 7, rear: 0.01, home: 0.7 }, bay: { back: 0, rear: 0, home: 1 },
};
const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Where it is `since` seconds after a shot: slammed back in a twentieth of a second, held there by its rams, then run home slowly. */
export function recoil(works: Works, since: number): { back: number; rear: number } {
  const k = KICK[works]; if (since < 0) return { back: 0, rear: 0 };
  const out = Math.min(1, since / 0.05), held = 0.14 * k.home, at = out * (1 - ease((since - held) / (k.home - held)));
  return { back: k.back * at, rear: k.rear * Math.min(1, since / 0.08) * Math.exp(-since * 4) * Math.cos(since * 9) };
}

/** A breath of gas: where it comes out, which way, when after the shot, and how it spreads. `on`: the part it rides. */
export type Wisp = { on: "arms" | "head"; at: P; way: P; wait: number; life: number; from: number; to: number; speed: number; /** How thick it is, 0 to 1. */ thick: number };
type Vent = { on: "arms" | "head"; at: P; way: P };
const pair = (on: Vent["on"], [x, y, z]: P, way: P): Vent[] => [{ on, at: [x, y, z], way }, { on, at: [x, y, -z], way: [way[0], way[1], -way[2]] }];
const VENTS: { readonly [W in Works]: readonly Vent[] } = {
  heavy: [...pair("head", [-109, 44, 22], [-1, 0.35, 0.2]), ...pair("arms", [58, 14, 24], [0.1, 1, 0.3]), ...pair("arms", [214, 1, 30], [0, 0.3, 1])],
  rail: [...pair("head", [-82, 80, 26], [-0.3, 1, 0.4]), ...pair("arms", [120, 12, 16], [0, 0.7, 1]), ...pair("arms", [250, 10, 14], [0, 0.7, 1])],
  phase: [...pair("head", [-60, 66, 20], [-0.4, 1, 0.2]), ...pair("arms", [-24, 26, 24], [-0.2, 1, 0.5])],
  horn: [...pair("head", [-215, 80, 40], [-1, 0.4, 0.3]), ...pair("arms", [130, 30, 40], [0, 0.6, 1]), ...pair("arms", [420, 20, 32], [0, 0.6, 1]), ...pair("arms", [700, 16, 28], [0, 0.6, 1])],
  box: pair("arms", [-78, 14, 24], [-1, 0.3, 0.2]), slag: pair("head", [-32, 47, 7], [-0.3, 1, 0.3]), guard: [], bay: [],
};
/** A steady chance, 0 to 1, from three numbers. */
const roll = (a: number, b: number, c: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Its over-pressure blowing off after a shot: a hard jet from each vent, and then steam that rolls up out of them for seconds, the way it comes out of a street grate. */
export function steam(works: Works, seed: number): Wisp[] {
  const big = works === "horn" ? 2.2 : works === "slag" ? 0.5 : 1;
  return VENTS[works].flatMap((v, i) => [
    ...[0, 1, 2].map((n): Wisp => ({ ...v, wait: 0.06 + n * 0.07, life: 0.9 + 0.5 * roll(seed, i, n), from: 3 * big, to: (40 + 18 * n) * big, speed: (110 - n * 24) * big, thick: 1 })),
    ...[0, 1, 2, 3, 4, 5].map((n): Wisp => { const r = roll(seed, i, n + 9); return { ...v, way: [v.way[0] + (r - 0.5) * 0.5, v.way[1] + 0.3, v.way[2] + (roll(seed, i, n + 20) - 0.5) * 0.5], wait: 0.25 + n * 0.6 + r * 0.4, life: 3.2 + 2.4 * r, from: 7 * big, to: (70 + 44 * r) * big, speed: (18 + 10 * r) * big, thick: 1 - n * 0.12 }; }),
  ]);
}

/** Seconds a gun takes to charge before it fires. */
export const CHARGES: { readonly [W in Works]: number } = { phase: 2.6, rail: 1.7, horn: 2.4, heavy: 0, guard: 0, slag: 0, box: 0, bay: 0 };
/** How full the barrel is `wait` seconds before it fires (0 empty, 1 lit to the mouth): each stage catches, holds, and hands on to the next. Below 0 it has fired, and dies back over a second and a half. */
export function charge(works: Works, wait: number, stages = 6): number {
  const lead = CHARGES[works]; if (!lead || wait > lead) return 0;
  if (wait < 0) return Math.max(0, 1 + wait / 1.5);
  const s = (1 - wait / lead) * stages, n = Math.floor(s); return Math.min(1, (n + ease((s - n) * 2.4)) / stages);
}

/** What bursts from the end of a barrel, straight on and out of its slots: burning charge for a cannon. `way` is in the gun's own frame, x the way it points. */
export type Burst = { /** Metres back from the mouth. */ back: number; way: P; wait: number; life: number; from: number; to: number; speed: number; heat: number };
export function blast(works: Works, seed: number): Burst[] {
  if (works !== "heavy" && works !== "horn" && works !== "slag") return [];
  const big = works === "horn" ? 2.4 : works === "slag" ? 0.45 : 1, one = (back: number, way: P, n: number, to: number, speed: number, heat: number): Burst => ({ back: back * big, way, wait: 0.012 * n, life: 0.45 + 0.6 * roll(seed, n, 3), from: 9 * big, to: to * big * (0.8 + 0.4 * roll(seed, n, 5)), speed: speed * big, heat });
  return [...[0, 1, 2, 3].map((n) => one(-6 - n * 16, [1, (roll(seed, n, 1) - 0.5) * 0.3, (roll(seed, n, 2) - 0.5) * 0.3], n, 46 - n * 6, 150 - n * 26, 0.95)), ...[1, -1].flatMap((s) => [0, 1].map((n) => one(8 + n * 12, [-0.25, 0.1, s], n + 4, 32, 130, 0.85)))];
}

/** One cone of a drive's flame, from its lip straight back: how long, how wide at its root, how far it opens by its end, its colour and how bright. */
export type Flame = { long: number; root: number; open: number; tint: number; glow: number };
/** The flame behind a drive with a mouth `r` across, pushing at `k` (0 to 1) at second `t`; null when it is a plain one, and burns the way its side's always have.
 *  A stolen drive burns two at once: short and blue round the outside, which is the navy's own fire, and through the
 *  middle of it, twice as long, the raw orange of what the Liberation squirts in. It is fed by hand, so it surges. */
export function flames(n: { r: number; forced?: true | undefined }, r: number, k: number, t: number): readonly Flame[] | null {
  if (!n.forced) return null;
  const surge = 0.94 + 0.04 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.9 + 1.3), j = k * surge;
  return [{ long: r * (2 + 8 * k), root: r * 1.12, open: 2 + 0.5 * k, tint: 0x2a86ff, glow: 0.8 * k }, { long: r * (3 + 34 * j), root: r * 0.42, open: 2.2 + 1.2 * k, tint: 0xff8418, glow: 3.6 * j }];
}
