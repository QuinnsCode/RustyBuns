// What a staged or a live battle throws, as fire: how a round flies and strikes, how a hull takes a hit, how a capital
// ship dies. Both sides of the war stage use these, the staged films (`bake`) and the battle's own set pieces.
import * as THREE from "three";
import type { Side } from "../names.ts";
import type { Fire, Vec } from "./fx.ts";
import type { HullModel } from "./hull.ts";
import { flockOf } from "./flock.ts";
import { fly, lands, trail, type Missile } from "./missiles.ts";
import { jumpsAt, rankAt } from "./ranks.ts";
import { standsOff } from "./shield.ts";
import { wornBy } from "./fine.ts";
import { WORKS, lanceMouth } from "./mounts.ts";
import { blast, steam } from "./ships/firing.ts";
import type { Boom } from "./boom.ts";
import { along, bow, bowed, chance, craftOf, diesAt, poseOf, shotsOf, velOf as goes, viaOf, type Actor, type Blast, type Mark, type Staging, type Strike, type Volley } from "./staging.ts";

/** Fire by side: the navy's white-blue, the Liberation's orange. */
export const TINT: Record<Side, { bolt: number; pdc: number; plume: number; plate: number }> = {
  navy: { bolt: 0x6db4ff, pdc: 0xffd9a0, plume: 0x7fc4ff, plate: 0x8b95a5 },
  rim: { bolt: 0xff7a28, pdc: 0xffb464, plume: 0xff8a38, plate: 0x7a4a30 },
};

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);

/** A run of numbers that is the same for the same seed. */
export function dice(seed: number) {
  let s = Math.imul(seed + 1, 2654435761) | 0;
  const next = () => { let t = (s = (s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const span = (a: number, b: number) => a + (b - a) * next();
  /** A direction, any way at all. */
  const way = (): Vec => { const u = span(-1, 1), a = next() * 6.2832, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a)]; };
  return { next, span, way };
}
export type Dice = ReturnType<typeof dice>;

const sparks = (f: Fire, d: Dice, at: Vec, vel: Vec, t: number, n: number, speed: number, size: number, out?: Vec) => {
  for (let i = 0; i < n; i++) {
    let w = d.way();
    if (out) w = add(w, out, 1.1);
    const k = speed * d.span(0.15, 1) ** 1.4;
    f.streak({ at, vel: add(vel, w, k), born: t, life: d.span(0.5, 2.2) * (0.6 + size * 0.02), len: d.span(1.5, 5) * (0.6 + size * 0.03), width: d.span(0.08, 0.2) * (0.7 + size * 0.02), tint: 0xffa04a, glow: d.span(3, 11), drag: 0.7 });
  }
};
const plates = (f: Fire, d: Dice, at: Vec, vel: Vec, t: number, n: number, speed: number, size: number, tint: number, out?: Vec) => {
  for (let i = 0; i < n; i++) {
    let w = d.way();
    if (out) w = add(w, out, 0.8);
    const s = size * d.span(0.25, 1) ** 2;
    f.shard({ at: add(at, d.way(), size * 0.6), vel: add(vel, w, speed * d.span(0.12, 1) / (1 + s * 0.08)), born: t, life: d.span(14, 40), size: [s * d.span(0.6, 1.7), s * d.span(0.06, 0.22), s * d.span(0.35, 1)], spin: d.span(-2.4, 2.4) / (1 + s * 0.12), heat: d.span(0.2, 1), seed: d.next(), tint });
  }
};

/** A round striking a hull: `size` in battle units (a heavy bolt is about 5). `out`: which way the hull's skin faces. */
export function hit(f: Fire, d: Dice, at: Vec, vel: Vec, t: number, size: number, plate: number, out?: Vec) {
  f.puff({ at, vel, born: t, life: 0.2, from: size * 1.5, to: size * 3.6, kind: "flash", heat: 1.2, tint: 0xffe2b8, seed: d.next() });
  for (let i = 0; i < 3; i++) f.puff({ at: add(at, d.way(), size * 0.35), vel: add(vel, out ?? d.way(), size * 0.9), born: t + i * 0.03, life: d.span(0.6, 1.3), from: size * 0.3, to: size * d.span(0.9, 1.5), kind: "fire", heat: d.span(0.7, 1.1), seed: d.next() });
  sparks(f, d, at, vel, t, Math.round(5 + size), 30 + size * 6, size, out);
  plates(f, d, at, vel, t, 2 + Math.round(size * 0.3), 16, size * 0.22, plate, out);
  f.lamp({ at: out ? add(at, out, size) : at, vel, born: t, life: 0.45, peak: 2, reach: size * 4, tint: 0xffb070 });
}

/** A round on good plating: a white scrape and a fan of sparks off the skin, a few chips, and the ship goes on. */
export function glance(f: Fire, d: Dice, at: Vec, vel: Vec, t: number, size: number, plate: number, out: Vec) {
  f.puff({ at, vel, born: t, life: 0.16, from: size, to: size * 2.6, kind: "flash", heat: 0.8, tint: 0xffe8cc, seed: d.next() });
  for (let i = 0; i < 9 + size; i++) f.streak({ at, vel: add(vel, add(d.way(), out, 1.3), (26 + size * 5) * d.span(0.2, 1)), born: t, life: d.span(0.4, 1.5), len: d.span(1.5, 5), width: d.span(0.08, 0.22), tint: 0xffb870, glow: d.span(3, 10), drag: 0.6 });
  plates(f, d, at, vel, t, 3, 12, size * 0.16, plate, out);
  f.puff({ at, vel: add(vel, out, 3), born: t, life: d.span(1.2, 2.4), from: size * 0.4, to: size * d.span(1.4, 2.4), kind: "vent", heat: 0.4, seed: d.next() });
  f.lamp({ at: add(at, out, size), vel, born: t, life: 0.3, peak: 1.3, reach: size * 4, tint: 0xffc890 });
}

/** A craft gone: a snap of light, a rag of fire, a few bright bits. */
export function pop(f: Fire, d: Dice, at: Vec, vel: Vec, t: number, size = 3) {
  f.puff({ at, vel, born: t, life: 0.16, from: size * 1.4, to: size * 3.4, kind: "flash", heat: 1, tint: 0xffe8c8, seed: d.next() });
  for (let i = 0; i < 3; i++) f.puff({ at, vel: add(vel, d.way(), size), born: t + i * 0.02, life: d.span(0.5, 1.1), from: size * 0.3, to: size * d.span(0.8, 1.4), kind: "fire", heat: 1, seed: d.next() });
  sparks(f, d, at, vel, t, 10, 34, 2);
  plates(f, d, at, vel, t, 4, 14, size * 0.35, 0x777777);
}

/** A warhead or a magazine: a white core, a rolling fireball, a thin shell racing out. */
export function burst(f: Fire, d: Dice, at: Vec, vel: Vec, t: number, size: number, plate: number, big = false) {
  f.puff({ at, vel, born: t, life: big ? 0.42 : 0.3, from: size * 1.6, to: size * (big ? 4.6 : 3.6), kind: "flash", heat: big ? 1.1 : 1, tint: 0xfff0dc, seed: d.next() });
  const n = big ? 16 : 8;
  for (let i = 0; i < n; i++) { const w = d.way(), k = size * d.span(0.15, 0.6); f.puff({ at: add(at, w, k), vel: add(vel, w, size * d.span(0.12, 0.45)), born: t + d.span(0, 0.18), life: d.span(1.4, big ? 5 : 3), from: size * 0.35, to: size * d.span(0.7, 1.5), kind: "fire", heat: d.span(0.6, 1.05), seed: d.next() }); }
  f.puff({ at, vel, born: t, life: big ? 2.6 : 1.3, from: size, to: size * (big ? 9 : 5), kind: "shell", heat: big ? 1 : 0.6, tint: 0xffc890, seed: d.next() });
  sparks(f, d, at, vel, t, big ? 130 : 40, 26 + size * 3, size);
  plates(f, d, at, vel, t, big ? 60 : 14, 8 + size * 0.7, size * 0.2, plate);
  f.lamp({ at, vel, born: t, life: big ? 3.2 : 1.4, peak: big ? 7 : 4, reach: size * 4, tint: 0xffc890 });
}

/** A shell into clean ice: nothing there burns. A snap of light, the ice it struck gone to steam and torn straight back out,
 *  and white chips that keep going, with the slow bank of ground ice left behind them. */
function chip(f: Fire, d: Dice, at: Vec, up: Vec, t: number, big: number) {
  f.puff({ at: add(at, up, 3), born: t, life: 0.18, from: 12 * big, to: 30 * big, kind: "flash", heat: 0.9, tint: 0xe8f4ff, seed: d.next() });
  f.lamp({ at: add(at, up, 16), born: t, life: 0.4, peak: 2.4, reach: 80, tint: 0xdcecff });
  for (let i = 0; i < 26; i++) f.puff({ at: add(at, d.way(), 4), vel: add([0, 0, 0], add(d.way(), up, 2.2), d.span(18, 62)), born: t + d.span(0, 0.12), life: d.span(0.9, 2.4), from: 3 * big, to: d.span(16, 34) * big, kind: "vent", heat: d.span(0.6, 1), seed: d.next() });
  for (let i = 0; i < 110; i++) { const z = d.span(0.25, 1.5) * big * d.next(); f.shard({ at: add(at, d.way(), 5), vel: add([0, 0, 0], add(d.way(), up, 1.4), 90 * d.span(0.08, 1) ** 2), born: t + d.span(0, 0.15), life: 60, size: [z * 1.5, z * 0.7, z], spin: d.span(-3, 3), heat: 0, seed: d.next(), tint: 0xdbe9f6 }); }
  for (let i = 0; i < 30; i++) { const k = d.next(); f.puff({ at: add(at, d.way(), 5), vel: add([0, 0, 0], add(d.way(), up, 1.2 + k * 1.4), d.span(2, 6) + k * 17), born: t + d.span(0, 0.35), life: d.span(7, 17), from: 4, to: d.span(16, 46), kind: "dust", heat: d.span(0.6, 1), tint: 0xdceaf6, seed: d.next() }); }
}

/** How a hull goes: its magazines all at once, its back breaking, or burning from end to end. */
export const DEATHS = ["magazine", "spine", "burn"] as const;
export type Death = (typeof DEATHS)[number];
/** The way a hull goes: a run of blasts under its skin for `lead` seconds, then its magazines at each break. `on` says
 *  where a place on it (fractions) is at a second. */
export function death(f: Fire, d: Dice, on: (where: Vec, t: number) => Vec, vel: Vec, t: number, long: number, cuts: readonly number[], plate: number, lead = 2.4, how: Death = "magazine") {
  for (let i = 0; i < 9; i++) { const at = t - lead * (1 - (i / 9) ** 0.7), where: Vec = [d.span(-0.8, 0.7), d.span(-0.1, 0.5), d.span(-0.45, 0.45)]; hit(f, d, on(where, at), vel, at, long * d.span(0.03, 0.06), plate, [0, where[1] < 0 ? -1 : 1, 0]); }
  cuts.forEach((c, i) => {
    const at = t + i * 0.22;
    if (how === "magazine") burst(f, d, on([c, 0, 0], at), vel, at, long * (i ? 0.17 : 0.24), plate, true);
    // Its back breaks: no fireball, only air and light out of the wound, and the plates going.
    else if (how === "spine") { burst(f, d, on([c, 0.1, 0], at), vel, at, long * 0.07, plate); for (let j = 0; j < 12; j++) f.puff({ at: on([c, d.span(-0.3, 0.3), d.span(-0.5, 0.5)], at), vel: add(vel, d.way(), long * d.span(0.1, 0.26)), born: at + d.span(0, 0.5), life: d.span(1.6, 3.6), from: long * 0.02, to: long * d.span(0.1, 0.2), kind: "vent", heat: 0.9, seed: d.next() }); }
    // It burns from the stern forward, one compartment after the next, until it is not a ship.
    else for (let j = 0; j < 9; j++) burst(f, d, on([-0.8 + j * 0.19 + i * 0.05, d.span(-0.1, 0.3), d.span(-0.3, 0.3)], at + j * 0.24), vel, at + j * 0.24, long * d.span(0.05, 0.1), plate, j % 4 === 3);
    // Fire along the tear, right across the beam.
    for (let j = 0; j < 14; j++) { const z = d.span(-0.6, 0.6), p = on([c + d.span(-0.08, 0.08), d.span(-0.2, 0.3), z], at); f.puff({ at: p, vel: add(vel, d.way(), long * 0.05), born: at + d.span(0, 0.9), life: d.span(1.5, 4.5), from: long * 0.02, to: long * d.span(0.06, 0.15), kind: "fire", heat: d.span(0.6, 1.1), seed: d.next() }); }
    plates(f, d, on([c, 0, 0], at), vel, at, 70, long * 0.16, long * 0.055, plate);
  });
  // It keeps burning: compartments letting go, air and fire out of the tears.
  for (let i = 0; i < 26; i++) {
    const at = t + 0.6 + d.span(0, 1) ** 1.5 * 12, c = cuts[i % Math.max(1, cuts.length)] ?? 0, where: Vec = i % 3 ? [c + d.span(-0.14, 0.14), d.span(-0.2, 0.25), d.span(-0.5, 0.5)] : [d.span(-0.85, 0.8), 0.2, d.span(-0.4, 0.4)], p = on(where, at);
    if (i % 4 === 0) burst(f, d, p, vel, at, long * d.span(0.025, 0.05), plate);
    else f.puff({ at: p, vel: add(vel, d.way(), long * 0.03), born: at, life: d.span(1.5, 3.5), from: long * 0.015, to: long * d.span(0.05, 0.1), kind: i % 4 === 1 ? "vent" : "fire", heat: d.span(0.6, 1), seed: d.next() });
  }
}

/** The light a ship leaves hyperspace in (or goes into it). */
export function jump(f: Fire, d: Dice, at: Vec, nose: Vec, t: number, long: number) {
  f.puff({ at, born: t - 0.05, life: 0.7, from: long * 0.35, to: long * 1.3, kind: "flash", heat: 0.9, tint: 0xbcd8ff, seed: d.next() });
  f.puff({ at, born: t, life: 0.9, from: long * 0.3, to: long * 1.6, kind: "shell", heat: 1, tint: 0x9cc4ff, seed: d.next() });
  for (let i = 0; i < 26; i++) f.streak({ at: add(add(at, nose, -long * d.span(0, 1.4)), d.way(), long * 0.32), vel: add([0, 0, 0], nose, long * 9), born: t - 0.04, life: d.span(0.12, 0.3), len: long * d.span(0.8, 2), width: long * 0.004, tint: 0xa8ccff, glow: 5 });
  f.lamp({ at, born: t, life: 0.8, peak: 4, reach: long, tint: 0xbcd8ff });
}

export const RATE = { bolt: 620, pdc: 520, flak: 620, torp: 150, lance: 2400, heat: 620, phase: 1e6, ballista: 1250, missile: 235, sling: 1000 } as const;
/** A slug slung off a long gun's coils: no fire, only a snap of light round the mouth. It is small and dark but for its hot
 *  skin, and the thread it leaves shows the bow it flew. Answers the second it gets there. */
export function sling(f: Fire, d: Dice, from: Vec, via: Vec, to: Vec, t: number, vel: Vec, big: number, v: number): number {
  const far = bowed(from, via, to), life = far / v, way = add(via, from, -1), n = add([0, 0, 0], way, 1 / (len(way) || 1)), steps = Math.ceil(life / 0.035);
  f.puff({ at: add(from, n, 3), vel, born: t, life: 0.12, from: 4 * big, to: 11 * big, kind: "flash", heat: 0.7, tint: 0xa8d0ff, seed: d.next() });
  for (let i = 0; i < 16; i++) { const w = d.way(), k = w[0] * n[0] + w[1] * n[1] + w[2] * n[2]; f.streak({ at: add(from, n, d.span(-14, 2)), vel: add(vel, add(w, n, -k), d.span(30, 90)), born: t + d.span(0, 0.06), life: d.span(0.06, 0.2), len: d.span(3, 9), width: 0.16, tint: 0x8cc4ff, glow: 9, drag: 2 }); }
  f.lamp({ at: add(from, n, 8), vel, born: t, life: 0.3, peak: 1.8, reach: 44, tint: 0x9cc8ff });
  for (let i = 0; i < steps; i++) {
    const p = bow(from, via, to, i / steps), q = bow(from, via, to, (i + 1) / steps), step = add(q, p, -1), long = len(step) || 1, w = add([0, 0, 0], step, 1 / long), born = t + (i / steps) * life;
    f.streak({ at: p, vel: add([0, 0, 0], step, steps / life), born, life: life / steps, len: 16 * big, width: 1.5 * big, tint: 0xffb070, glow: 22 });
    f.streak({ at: q, vel: add([0, 0, 0], w, 0.5), born, life: 2.6 - 1.9 * (i / steps), len: long * 1.5, width: 2 * big * (1 - 0.85 * (i / steps)), tint: 0xe09a68, glow: 1.6 * (1 - 0.7 * (i / steps)), laid: true });
  }
  return t + life;
}
/** What a shield does behind a slug that has gone through it: a pinhole, a little crown round it, and then the whole
 *  blow coming back out of it in one thin column, the way water leaps after a stone. `out` is back the way the slug came. */
function spout(f: Fire, d: Dice, at: Vec, out: Vec, vel: Vec, t: number, big: number) {
  f.puff({ at, vel, born: t, life: 0.1, from: 2 * big, to: 5 * big, kind: "flash", heat: 0.9, tint: 0xe8f4ff, seed: d.next() });
  for (let i = 0; i < 26; i++) { const w = d.way(), k = w[0] * out[0] + w[1] * out[1] + w[2] * out[2]; f.streak({ at, vel: add(vel, add(add(w, out, -k), out, 0.7), d.span(14, 26)), born: t + 0.03, life: d.span(0.25, 0.6), len: d.span(1.5, 4), width: 0.16 * big, tint: 0x9cd0ff, glow: 4, drag: 2.2 }); }
  for (let i = 0; i < 90; i++) { const k = d.next(); f.streak({ at: add(at, d.way(), 0.5), vel: add(vel, add(out, d.way(), 0.035), (18 + 105 * k) * Math.sqrt(big)), born: t + 0.16 + d.span(0, 0.3), life: 0.5 + 1.1 * k, len: d.span(3, 9), width: d.span(0.16, 0.42) * big, tint: k > 0.8 ? 0xffffff : 0x8cc8ff, glow: d.span(3, 9), drag: 1.1 }); }
  f.lamp({ at: add(at, out, 4), vel, born: t, life: 0.5, peak: 0.6 * big, reach: 26, tint: 0x9cc8ff });
}
/** A slug through bare plate and frame: nothing there burns. The metal it went through runs, and comes off as slow bright drops
 *  that cool as they go. `out`: the way out of the hull there. */
function slag(f: Fire, d: Dice, at: Vec, out: Vec, vel: Vec, t: number, big: number) {
  f.puff({ at, vel, born: t, life: 0.16, from: 4 * big, to: 10 * big, kind: "flash", heat: 0.9, tint: 0xffdcb0, seed: d.next() });
  for (let i = 0; i < 80; i++) { const k = d.next(); f.streak({ at: add(at, d.way(), 0.8 * big), vel: add(vel, add(out, d.way(), 0.55), 3 + 46 * k ** 2.2), born: t + d.span(0, 0.7) * (1 - k), life: d.span(1.6, 4.6), len: d.span(0.6, 1.8) * big, width: d.span(0.3, 0.95) * big * (1.1 - k * 0.6), tint: k > 0.75 ? 0xffc060 : 0xff6a20, glow: d.span(4, 11) }); }
  for (let i = 0; i < 22; i++) { const z = d.span(0.4, 1.5) * big; f.shard({ at: add(at, d.way(), 1.2 * big), vel: add(vel, add(out, d.way(), 0.7), d.span(2, 17)), born: t + d.span(0, 0.3), life: d.span(14, 30), size: [z * 1.4, z * 0.7, z], spin: d.span(-2, 2), heat: 1, seed: d.next(), tint: 0x5c4a40 }); }
  for (let i = 0; i < 4; i++) f.lamp({ at: add(at, out, 4 * big), vel, born: t + i * 0.45, life: 0.6, peak: 1.7 * 0.7 ** i, reach: 20, tint: 0xff8038 });
}
/** A slug through her power, guns or drives: what it hits there carries its own air, so it burns in space. The fire goes along
 *  the mains (`toward` her bow or her stern) and breaks out through the plate at one place after the next, and at the hole it
 *  is drawn out and sucked back in as she breathes. `on`: where a place on her skin is, and the way out of it. */
function runs(f: Fire, d: Dice, on: (x: number, t: number) => { at: Vec; out: Vec }, from: number, toward: 1 | -1, velAt: (t: number) => Vec, t: number, plate: number) {
  const stops = 11, to = toward * 0.84 - from, out1 = (p: { at: Vec; out: Vec }, s: number, big: number, kept: number) => { for (let j = 0; j < 3; j++) f.puff({ at: add(p.at, d.way(), big * 0.4), vel: add(velAt(s), add(p.out, d.way(), 0.35), big * d.span(2, 5)), born: s + j * 0.05, life: kept * d.span(0.7, 1.2), from: big * 0.5, to: big * d.span(1.5, 2.6), kind: "fire", heat: d.span(0.8, 1.15), seed: d.next(), fed: true }); };
  for (let i = 1; i <= stops; i++) {
    const s = t + 0.1 + i * 0.2 + d.span(0, 0.07), x = from + (to * i) / stops, last = i === stops, p = on(x, s), big = last ? 9 : d.span(3.4, 5.6);
    f.puff({ at: p.at, vel: velAt(s), born: s, life: 0.16, from: big, to: big * 2.6, kind: "flash", heat: 1, tint: 0xffe2b8, seed: d.next() });
    sparks(f, d, p.at, velAt(s), s, last ? 50 : 12, 60, 6, p.out); plates(f, d, p.at, velAt(s), s, last ? 14 : 3, 16, 1.5, plate, p.out);
    f.lamp({ at: add(p.at, p.out, 6), vel: velAt(s), born: s, life: 0.6, peak: last ? 3.4 : 1.8, reach: 24, tint: 0xffa860 });
    // Each place it has broken out at goes on burning, lower every time.
    for (let k = 0; k < (last ? 9 : 6); k++) { const q = s + k * d.span(0.34, 0.5); out1(on(x, q), q, big * (1 - k * 0.09), 1); }
  }
  for (let k = 0; k < 12; k++) {
    const s = t + 0.12 + k * 0.42, p = on(from, s), v = velAt(s), big = 6 * (1 - k / 18);
    out1(p, s, big, 0.9);
    for (let j = 0; j < 5; j++) f.puff({ at: add(add(p.at, p.out, big * d.span(1.6, 3)), d.way(), big * 0.8), vel: add(v, p.out, -big * d.span(2.4, 4)), born: s + 0.2 + j * 0.02, life: d.span(0.45, 0.7), from: big * 0.9, to: big * 0.35, kind: "fire", heat: 0.85, seed: d.next(), fed: true });
  }
}
/** One round on its way: where from, at what, when. Answers the second it gets there. */
export function round(f: Fire, d: Dice, gun: Volley["gun"], side: Side, from: Vec, to: Vec, t: number, vel: Vec = [0, 0, 0], big = 1, fast?: number, fine = false): number {
  const dir: Vec = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], far = len(dir) || 1, n: Vec = [dir[0] / far, dir[1] / far, dir[2] / far], v = fast ?? RATE[gun], life = far / v, c = TINT[side];
  if (gun === "bolt") {
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 20 * big, width: 0.8 * big, tint: c.bolt, glow: 13 });
    if (big > 1.5) { f.lamp({ at: add(from, n, 8), vel, born: t, life: 0.4, peak: 1.6, reach: 34, tint: c.bolt }); for (let i = 0; i < 4; i++) f.puff({ at: add(from, n, 3 + i * 3), vel: add(vel, n, 9 - i * 2), born: t + 0.02, life: d.span(0.7, 1.5), from: 2, to: d.span(6, 11), kind: "vent", heat: 0.5, seed: d.next() }); }
    f.puff({ at: add(from, n, 2), vel, born: t, life: 0.14 * Math.sqrt(big), from: 3 * big, to: 7 * big, kind: "flash", heat: 0.8, tint: c.bolt, seed: d.next() });
  } else if (gun === "lance") {
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 150, width: 1.9, tint: c.bolt, glow: 26 });
    f.puff({ at: add(from, n, 4), vel, born: t, life: 0.4, from: 12, to: 34, kind: "flash", heat: 1.6, tint: c.bolt, seed: d.next() });
    f.lamp({ at: add(from, n, 14), born: t, life: 0.4, peak: 4, reach: 60, tint: c.bolt });
  } else if (gun === "heat") {
    // A slug as hot as it can be thrown: slow, heavy, orange, with the gun's own gas rolling off after it.
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 46, width: 2.2 * big, tint: 0xff8a3c, glow: 16 });
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 9, width: 3.4 * big, tint: 0xffd9a8, glow: 22 });
    f.puff({ at: add(from, n, 8), vel, born: t, life: 0.3, from: (fine ? 5 : 10) * big, to: (fine ? 13 : 26) * big, kind: "flash", heat: fine ? 0.45 : 0.9, tint: 0xffb070, seed: d.next() });
    for (let i = 0; i < 7; i++) f.puff({ at: add(from, n, 6 + i * 7), vel: add(vel, n, 34 - i * 4), born: t + 0.03, life: d.span(1.6, 3.4), from: 5, to: d.span(16, 30), kind: "vent", heat: 0.6, tint: 0xd8c8b8, seed: d.next() });
    f.lamp({ at: add(from, n, 16), vel, born: t, life: 0.7, peak: fine ? 1.1 : 2.6, reach: fine ? 50 : 70, tint: 0xffa050 });
  } else if (gun === "ballista") {
    // An iron rod down a pair of rails: a white crack along the barrel, the gun's gas thrown out to both sides, and the rod itself glowing from the rubbing.
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 30 * big, width: 0.55 * big, tint: side === "navy" ? 0xdfeaff : 0xffd8b0, glow: 15 });
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 120 * big, width: 0.18 * big, tint: c.bolt, glow: 5 });
    f.streak({ at: add(from, n, 60 * big), vel: add([0, 0, 0], n, 500), born: t, life: 0.12, len: 60 * big, width: 1.1 * big, tint: 0xffffff, glow: 14, laid: true });
    f.puff({ at: add(from, n, 5), vel, born: t, life: 0.2, from: 5 * big, to: 16 * big, kind: "flash", heat: 0.9, tint: c.bolt, seed: d.next() });
    const across: Vec = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0];
    for (let i = 0; i < 12; i++) f.puff({ at: add(from, n, d.span(-4, 8)), vel: add(add(vel, across, (i % 2 ? 1 : -1) * d.span(9, 26)), d.way(), 3), born: t + 0.01, life: d.span(0.8, 2.2), from: 1.5, to: d.span(6, 13) * big, kind: "vent", heat: 0.6, tint: 0xcfd8e4, seed: d.next() });
    f.lamp({ at: add(from, n, 10), vel, born: t, life: 0.35, peak: 3, reach: 46, tint: c.bolt });
  } else if (gun === "torp") {
    f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 34, width: 0.75, tint: c.plume, glow: 9 });
    f.puff({ at: from, vel: add([0, 0, 0], n, v), born: t, life, from: 5, to: 5, kind: "flash", heat: 0.9, tint: c.plume, seed: d.next() });
  } else f.streak({ at: from, vel: add([0, 0, 0], n, v), born: t, life, len: 7, width: 0.17, tint: c.pdc, glow: 8 });
  return t + life;
}
/** One flak burst: a snap of light, then a rag of grey with the sun on it. */
export const flak = (f: Fire, d: Dice, at: Vec, t: number, size: number) => f.puff({ at, born: t, life: d.span(0.9, 1.9), from: size * 0.5, to: size * d.span(1.1, 1.8), kind: "flak", heat: 1, tint: 0xffdcb0, seed: d.next() });

/** Where a place on an actor is at a second (its pieces' drift left out). */
export function placeOn(a: Actor, h: { len: number; unit: number; half: Vec }, where: Vec, t: number): Vec {
  const p = poseOf(a, t), v = new THREE.Vector3(where[0] * h.half[0], where[1] * h.half[1], where[2] * h.half[2]).applyEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX"));
  return [p.x + v.x, p.y + v.y, p.z + v.z];
}

/** Where something from `from` aimed at a place on a shielded ship meets the shield: the point, and its direction from the middle. */
/** Where a line going `way` through `where` goes into a ship's sides and comes out of them, in her own halves: her sides
 *  are a little inside her widest. */
export function through(a: Actor, half: Vec, way: Vec, where: Vec, t: number): { in: Vec; out: Vec } {
  const p = poseOf(a, t), v = new THREE.Vector3(...way).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX")).invert()), side: Vec = [0.94, 0.62, 0.7], go: Vec = [v.x / half[0], v.y / half[1], v.z / half[2]];
  let near = -Infinity, far = Infinity;
  for (const n of [0, 1, 2] as const) { if (Math.abs(go[n]) < 1e-6) continue; const a1 = (-side[n] - where[n]) / go[n], b1 = (side[n] - where[n]) / go[n]; near = Math.max(near, Math.min(a1, b1)); far = Math.min(far, Math.max(a1, b1)); }
  const on = (k: number): Vec => [where[0] + go[0] * k, where[1] + go[1] * k, where[2] + go[2] * k];
  return { in: on(Math.min(0, near)), out: on(Math.max(0, far)) };
}
export function meets(a: Actor, half: Vec, from: Vec, where: Vec, t: number): { at: Vec; way: Vec } | null {
  const p = poseOf(a, t), r = standsOff(half), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX")), eye = new THREE.Vector3(from[0] - p.x, from[1] - p.y, from[2] - p.z).applyQuaternion(q.clone().invert());
  const e = new THREE.Vector3(eye.x / r[0], eye.y / r[1], eye.z / r[2]), g = new THREE.Vector3((where[0] * half[0]) / r[0], (where[1] * half[1]) / r[1], (where[2] * half[2]) / r[2]).sub(e), b = e.dot(g), aa = g.lengthSq(), k = b * b - aa * (e.lengthSq() - 1);
  if (k < 0) return null;
  e.addScaledVector(g, (-b - Math.sqrt(k)) / aa);
  const way: Vec = [e.x, e.y, e.z], w = new THREE.Vector3(e.x * r[0], e.y * r[1], e.z * r[2]).applyQuaternion(q);
  return { at: [p.x + w.x, p.y + w.y, p.z + w.z], way };
}

/** Every round, hit and death of a staging, laid down once: what struck each shield, and the missiles that will be flying. */
/** The film with every shot aimed at plate: where it meets the ship it is meant for, coming from where it comes from. */
export function landed(s: Staging, hulls: ReadonlyMap<string, HullModel>): Staging {
  const by = new Map(s.actors.map((a) => [a.id, a]));
  return !s.volleys ? s : { ...s, volleys: s.volleys.map((v) => {
    const a = "on" in v.to ? by.get(v.to.on) : undefined, h = a && hulls.get(a.id), g = "on" in v.from ? by.get(v.from.on) : undefined;
    if (!a || !h || !("on" in v.to) || !v.to.where || v.held) return v;
    const p = poseOf(a, v.start), q = v.via ? { x: v.via.at[0], y: v.via.at[1], z: v.via.at[2] } : g ? poseOf(g, v.start) : "on" in v.from ? p : { x: v.from[0], y: v.from[1], z: v.from[2] };
    const way = new THREE.Vector3(q.x - p.x, q.y - p.y, q.z - p.z).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX")).invert());
    return { ...v, to: { ...v.to, where: h.land(v.to.where, way) } };
  }) };
}
export function bake(f: Fire, s: Staging, hulls: ReadonlyMap<string, HullModel>, half: (id: string) => Vec, /** The film ships are worn (fine.ts). */ fine = false): { struck: ReadonlyMap<string, readonly Strike[]>; missiles: readonly Missile[]; booms: readonly Boom[] } {
  const missiles: Missile[] = [], booms: Boom[] = [];
  f.clear(); f.airless = s.vacuum ?? false;
  const struck = new Map(s.actors.filter((a) => a.shield).map((a): [string, Strike[]] => [a.id, []]));
  const shielded = (m: Mark, t: number) => "on" in m && t < (by.get(m.on)?.shield?.until ?? -Infinity);
  const by = new Map(s.actors.map((a) => [a.id, a]));
  const at = (m: Mark, t: number): Vec => {
    if (!("on" in m)) return m;
    const a = by.get(m.on), h = hulls.get(m.on);
    return a && h ? placeOn(a, { len: h.len, unit: h.unit, half: half(m.on) }, m.where ?? [0, 0, 0], t) : [0, 0, 0];
  };
  /** Which way a mark is from the middle of a ship, in her own frame. */
  const wayTo = (a: Actor, to: Mark) => (t: number) => { const p = poseOf(a, t), m = at(to, t); return new THREE.Vector3(m[0] - p.x, m[1] - p.y, m[2] - p.z).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX")).invert()); };
  const fleets = s.ranks ?? [], crowd = new Map<Volley, { r: NonNullable<Staging["ranks"]>[number]; i: number; far: number }[]>();
  /** Round `n` of a volley leaves from the mouth of the weapon that throws it, and `off` is the way out of the hull there. */
  const mouth = (v: Volley, t: number, n: number): { at: Vec; off: Vec | null } => {
    const a = "on" in v.from ? by.get(v.from.on) : undefined, h = a && hulls.get(a.id);
    // From a fleet too many to name: each round is one of the ships nearest there, off her bow.
    if (!("on" in v.from)) { const o = v.from, all = (crowd.get(v) ?? crowd.set(v, fleets.flatMap((r) => r.at.map((_, i) => ({ r, i, far: len(add(rankAt(r, i, v.start), o, -1)) }))).filter((c) => c.far < 1400).sort((x, y) => x.far - y.far).slice(0, 5)).get(v))!, c = all[n % (all.length || 1)]; return { at: c ? add(rankAt(c.r, c.i, t), [Math.cos(c.r.yaw), 0.1, -Math.sin(c.r.yaw)], 50) : o, off: null }; }
    if (!a || !h) return { at: at(v.from, t), off: null };
    const m = WORKS[v.gun] ? h.mounts?.seat(v, v.from.where ?? [0, 0, 0], wayTo(a, v.to)) : null, own = m ? h.mounts!.mouth(m, t, n) : v.gun === "lance" ? new THREE.Vector3(...lanceMouth(wornBy(a), n, h.fine)) : null;
    if (!own) return { at: at(v.from, t), off: null };
    if (m && v.gun !== "phase") m.shots.push(t);
    const s: Vec = [(own.x * h.unit) / half(a.id)[0], (own.y * h.unit) / half(a.id)[1], (own.z * h.unit) / half(a.id)[2]], on = at({ on: a.id, where: s }, t), out = m ? at({ on: a.id, where: [s[0], s[1] + m.up, s[2]] }, t) : null;
    return { at: on, off: out && add(out, on, -1) };
  };
  const velOf = (m: Mark, t: number): Vec => { const a = "on" in m ? by.get(m.on) : undefined; return a ? goes(a, t) : [0, 0, 0]; };
  s.wreck?.forEach((w, i) => {
    const d = dice(900 + i);
    for (let n = 0; n < w.count; n++) { const k = w.size * d.next() ** 3 + w.size * 0.04, y = d.way(), r = d.next() ** 0.6; f.shard({ at: [w.at[0] + y[0] * r * w.spread[0], w.at[1] + y[1] * r * w.spread[1], w.at[2] + y[2] * r * w.spread[2]], vel: add(w.drift ?? [0, 0, 0], d.way(), 0.6), born: -500, life: 1e5, size: [k * d.span(0.6, 1.8), k * d.span(0.06, 0.3), k * d.span(0.4, 1)], spin: d.span(-0.5, 0.5), heat: 0, seed: d.next(), tint: TINT[w.side ?? "rim"].plate }); }
  });
  s.actors.forEach((a, i) => {
    const h = hulls.get(a.id);
    if (!h) return;
    const d = dice(300 + i), vel = goes(a, a.breaks ? a.breaks.at + 1 : 0), long = h.len * h.unit, on = (where: Vec, t: number) => at({ on: a.id, where }, t);
    h.heal(); h.mounts?.rest();
    for (const w of a.wounds ?? []) {
      h.wound(w.where, w.size / h.unit, w.at);
      if (!w.quiet) hit(f, d, on(w.where, w.at), goes(a, w.at), w.at, w.size * 0.6, TINT[h.side].plate, [0, w.where[1] < 0 ? -0.6 : 0.8, Math.sign(w.where[2])]);
      // A wound that has been there a while still leaks a little fire.
      for (let n = 0; n < 16; n++) { const t = Math.max(0, w.at) + n * 0.9 + d.span(0, 0.8); f.puff({ at: on(w.where, t), vel: add(goes(a, t), d.way(), 1.5), born: t, life: d.span(0.8, 1.8), from: w.size * 0.12, to: w.size * d.span(0.3, 0.55), kind: n % 3 ? "fire" : "vent", heat: d.span(0.45, 0.8), seed: d.next() }); }
    }
    if (a.breaks) death(f, d, on, vel, a.breaks.at, long, a.breaks.cuts, TINT[h.side].plate, a.breaks.lead, a.breaks.how);
    for (const t of [a.comes, a.leaves]) if (t !== undefined) { const yaw = a.turn?.[0] ?? 0; jump(f, d, add(a.at, a.vel ?? [0, 0, 0], t), [Math.cos(yaw), 0, -Math.sin(yaw)], t, long); }
  });
  // Seated first to last, so that a weapon's turn round to its next mark starts from its last.
  [...(s.volleys ?? [])].sort((a, b) => a.start - b.start).forEach((v) => mouth(v, v.start, 0));
  for (const h of hulls.values()) for (const m of h.mounts?.all ?? []) m.shots = [];
  for (const a of s.actors) { const m = hulls.get(a.id)?.mounts, first = a.ready === undefined ? undefined : s.volleys?.find((v) => "on" in v.from && v.from.on === a.id); if (m && first && a.ready !== undefined) m.ready = { at: a.ready, way: wayTo(a, first.to) }; }
  // What a searchlight falls on is lit by it.
  s.lights?.forEach((l) => { if (!hulls.get(l.on)?.lamps) for (let t = l.path[0]![0]; t < l.path.at(-1)![0]; t += 0.12) f.lamp({ at: along(l.path, t), born: t, life: 0.24, peak: 1.5, reach: l.wide * 1.6, tint: l.tint }); });
  s.volleys?.forEach((v, i) => {
    if (v.gun === "phase") {
      const d = dice(50 + i), a = "on" in v.to ? by.get(v.to.on) : undefined, up = a?.shield?.until ?? -Infinity, w = "on" in v.to ? v.to.where ?? [0, 0, 0] : [0, 0, 0] as const;
      if (!a) return;
      // Off a film gun's lenses as it lights, and again while it burns: space shoved out of the way, and bent.
      const gun = fine && "on" in v.from ? hulls.get(v.from.on) : undefined;
      if (gun?.mounts?.all.some((m) => m.film)) for (let t = v.start; t < v.end; t += 0.7) { const o = mouth(v, t, 1).at, run = add(at(v.to, t), o, -1); booms.push({ from: o, to: add(o, run, 26 / (len(run) || 1)), born: t, ends: t + 0.4, size: gun.unit * (t === v.start ? 1.5 : 0.8) }); }
      const on0 = v.start, m = on0 < up ? meets(a, half(a.id), mouth(v, on0, 1).at, w, on0) : null, till = Math.min(v.end, up);
      if (m) struck.get(a.id)?.push({ at: on0, where: m.way, size: 1.25 * (v.size ?? 1), hold: till - on0, now: (t) => meets(a, half(a.id), mouth(v, Math.min(t, till), 1).at, w, Math.min(t, till))?.way ?? m.way });
      for (let t = on0; t < v.end; t += 0.14) {
        const on = t < up ? meets(a, half(a.id), mouth(v, t, 1).at, w, t)?.at : undefined, p = on ?? at(v.to, t), vel = goes(a, t);
        f.lamp({ at: p, vel, born: t, life: 0.4, peak: on ? 0.7 : 1.7, reach: 40, tint: 0x9cc8ff });
        if (!on) { f.puff({ at: p, vel, born: t, life: 0.3, from: 3, to: 8, kind: "flash", heat: 0.7, tint: 0xd8ecff, seed: d.next() }); sparks(f, d, p, vel, t, 9, 34, 5, [0, 0.7, 0]); f.puff({ at: p, vel: add(vel, d.way(), 3), born: t, life: d.span(1.5, 3.5), from: 2, to: d.span(8, 17), kind: "vent", heat: 0.6, seed: d.next() }); }
      }
      if (v.end > up) hulls.get(a.id)?.wound([...w], 13 / (hulls.get(a.id)?.unit ?? 1), Math.max(up, v.start));
      return;
    }
    const d = dice(50 + i), sp: Vec = typeof v.spread === "number" ? [v.spread, v.spread * 0.5, v.spread] : v.spread ?? [6, 4, 6];
    let shot = 0;
    for (const t of shotsOf(v)) {
      const via = viaOf(v, shot), { at: left, off: out } = mouth(v, t, shot++); let from = left;
      if (v.gun === "flak") { const c = at(v.to, t), p: Vec = [c[0] + d.span(-1, 1) * sp[0], c[1] + d.span(-1, 1) * sp[1], c[2] + d.span(-1, 1) * sp[2]], hits = round(f, d, "flak", v.side, from, p, t); flak(f, d, p, hits, d.span(4, 9)); continue; }
      // Aim where it will be; point defence walks its stream.
      const lead = t + (via ? bowed(from, via, at(v.to, t + 3)) : len(add(at(v.to, t), from, -1))) / (v.fast ?? RATE[v.gun]), sway = v.gun === "pdc" ? Math.sin(t * 1.7 + i) : 0;
      const aim = at(v.to, lead), to: Vec = [aim[0] + (d.span(-1, 1) * 0.35 + sway) * sp[0], aim[1] + d.span(-1, 1) * sp[1], aim[2] + (d.span(-1, 1) * 0.35 - sway) * sp[2]];
      let m: Missile | null = null;
      if (v.gun === "missile") {
        // Out of the side it is mounted on, and after its mark wherever that goes.
        const seat = "on" in v.from ? v.from.where ?? [0, 0, 0] : [0, 0, 0], off = out ?? ("on" in v.from ? add(from, at({ on: v.from.on, where: [seat[0], seat[1] * 0.5, seat[2] * 0.5] }, t), -1) : ([0, 1, 0] as const)), n = len(off) || 1, miss = add(to, aim, -1), up = by.get("on" in v.to ? v.to.on : ""), shieldAt = (w: number) => up && w < (up.shield?.until ?? -Infinity) ? meets(up, half(up.id), from, "on" in v.to ? v.to.where ?? [0, 0, 0] : [0, 0, 0], w)?.at : undefined;
        m = fly(from, velOf(v.from, t), add([0, 0, 0], off, 1 / n), (w) => shieldAt(w) ?? add(at(v.to, w), miss), t, v.side, v.tip ?? "breach", d, d.next() < (v.downed ?? 0));
        missiles.push(m); trail(f, d, m);
        if (m.lost || v.miss) continue;
      }
      const end = v.miss || v.gun === "pdc" ? add(from, add(to, from, -1), 2.4) : to, big = v.size ?? (m ? 2 : 1), then = m ? m.ends : via ? sling(f, d, from, via, end, t, velOf(v.from, t), big, v.fast ?? RATE.sling) : round(f, d, v.gun, v.side, from, end, t, velOf(v.from, t), big, v.fast, fine);
      if (v.miss || v.gun === "pdc") continue;
      // The last of its bow is the way it comes in.
      if (via) from = bow(from, via, end, 0.94);
      if (via && !v.held && shielded(v.to, then) && "on" in v.to) {
        const a = by.get(v.to.on)!, m = meets(a, half(v.to.on), from, v.to.where ?? [0, 0, 0], then), back = add(from, to, -1);
        if (m) { struck.get(v.to.on)?.push({ at: then, where: m.way, size: Math.min(1, big), hold: 0.05, through: true }); spout(f, d, m.at, add([0, 0, 0], back, 1 / (len(back) || 1)), goes(a, then), then, big); }
      } else if (shielded(v.to, then) && "on" in v.to) {
        // The shield has it: it sinks in, and nothing gets through.
        const w = v.to.where ?? [0, 0, 0], a = by.get(v.to.on)!, m = meets(a, half(v.to.on), from, [w[0] + d.span(-0.3, 0.3), w[1], w[2] + d.span(-0.3, 0.3)], then);
        if (m) { struck.get(v.to.on)?.push({ at: then, where: m.way, size: 0.3 + big * 0.2, hold: 0.3 }); f.lamp({ at: m.at, vel: goes(a, then), born: then, life: 0.9, peak: 0.5 * big, reach: 34, tint: 0x9cc8ff }); }
        continue;
      }
      if (v.gun === "heat" && !("on" in v.to)) {
        const rock = s.vacuum && s.ice ? s.rocks?.find((r) => r.shelled && len(add(to, r.at, -1)) < r.r * 2.2) : undefined;
        if (rock && !rock.iron) { chip(f, d, to, add([0, 0, 0], add(from, to, -1), 1 / (len(add(from, to, -1)) || 1)), then, big); continue; }
        // Into rock: a white pool, and the rock it has melted thrown back the way it came, in a cone.
        const up = add([0, 0, 0], add(from, to, -1), 1 / (len(add(from, to, -1)) || 1));
        f.puff({ at: add(to, up, 3), born: then, life: 0.35, from: 14 * big, to: 34 * big, kind: "flash", heat: 0.9, tint: 0xffc890, seed: d.next() });
        f.lamp({ at: add(to, up, 16), born: then, life: 2.6, peak: 3, reach: 80, tint: 0xff9a50 });
        for (let i = 0; i < 90; i++) { const w = add(d.way(), up, 1.5), k = 70 * d.span(0.1, 1) ** 2; f.streak({ at: to, vel: add([0, 0, 0], w, k), born: then + d.span(0, 0.15), life: d.span(2, 6), len: d.span(1.5, 5), width: d.span(0.2, 0.7), tint: 0xff8030, glow: d.span(3, 9) }); }
        // Ground rock in a cone: a fast thin spray, and a slow thick bank of it at the crater.
        for (let i = 0; i < 34; i++) { const k = d.next(); f.puff({ at: add(to, d.way(), 5), vel: add([0, 0, 0], add(d.way(), up, 1.2 + k * 1.4), d.span(2, 6) + k * 17), born: then + d.span(0, 0.35), life: d.span(7, 17), from: 4, to: d.span(16, 46), kind: "dust", heat: d.span(0.5, 0.95), tint: s.ice ? 0xc4dcf0 : 0xb8a288, seed: d.next() }); }
        continue;
      }
      const back = add(from, to, -1), n = len(back) || 1, plate = TINT[v.side === "navy" ? "rim" : "navy"].plate;
      const hull = "on" in v.to ? by.get(v.to.on) : undefined;
      if (hull && !m && v.gun !== "ballista" && !via && then < (hull.armor ?? -Infinity)) {
        const m = hulls.get(hull.id), w = "on" in v.to ? v.to.where ?? [0, 0, 0] : [0, 0, 0], big2 = d.span(3, 5) * Math.max(1, big);
        glance(f, d, to, velOf(v.to, then), then, big2, plate, add([0, 0, 0], back, 1 / n));
        if (m && d.next() < 0.6) m.wound([w[0] + d.span(-0.22, 0.22), w[1] + d.span(-0.2, 0.2), w[2]], (big2 * 0.8) / m.unit, then);
        continue;
      }
      if (m) { const spot = m.way.at(-1)!, w = "on" in v.to ? v.to.where ?? [0, 0, 0] : [0, 0, 0] as const; lands(f, d, m, spot, (s) => ("on" in v.to ? at({ on: v.to.on, where: w }, s) : spot), velOf(v.to, then), plate, add([0, 0, 0], back, 1 / n)); }
      else if (v.gun === "bolt") hit(f, d, to, velOf(v.to, then), then, d.span(3, 5.5) * big, plate, add([0, 0, 0], back, 1 / n));
      else if (v.gun === "ballista" || via) {
        // In one side, through whatever was there, and out of the other a moment later with a piece of the ship behind it.
        const on = add([0, 0, 0], back, -1 / n), vel = velOf(v.to, then), who = "on" in v.to ? by.get(v.to.on) : undefined, w = "on" in v.to ? v.to.where ?? [0, 0, 0] : [0, 0, 0] as const, box = who ? through(who, half(who.id), on, [w[0] + d.span(-0.1, 0.1), w[1], w[2] + d.span(-0.1, 0.1)], then) : { in: w, out: w }, plated = who && hulls.get(who.id), hole = plated ? { in: plated.land(box.in), out: plated.land(box.out) } : box;
        const finds = who && plated ? v.finds : undefined, first = shot === 1;
        const face = (i: number, s: number): Vec => (who ? at({ on: who.id, where: i % 2 ? hole.out : hole.in }, s) : add(to, on, i % 2 ? 10 : 0)), near = face(0, then), far = face(1, then + 0.05);
        if (!finds) hit(f, d, near, vel, then, d.span(6, 8) * big, plate, add([0, 0, 0], on, -1)); else { slag(f, d, near, add([0, 0, 0], on, -1), vel, then, 1.4); slag(f, d, far, on, vel, then + 0.05, 2); }
        if (finds && finds !== "plate" && who && plated && first) {
          // Out through the side the camera and the gun are on, a little above her middle.
          const side = Math.sign(hole.in[2]) || 1, spots = new Map<number, Vec>(), seat = (x: number) => spots.get(x) ?? spots.set(x, plated.land([x, 0.12, side * 0.75])).get(x)!;
          runs(f, d, (x, s) => { const q = seat(x), a = at({ on: who.id, where: q }, s), b = add(at({ on: who.id, where: [q[0], q[1] + 0.35, q[2] + side * 0.6] }, s), a, -1); return { at: a, out: add([0, 0, 0], b, 1 / (len(b) || 1)) }; }, hole.in[0], finds.mains, (s) => velOf(v.to, s), then + 0.1, plate);
          for (const k of [0.45, 1]) { const x = hole.in[0] + (finds.mains * 0.84 - hole.in[0]) * k; plated.wound([x, 0.12, side * 0.75], 9 / plated.unit, then + 0.2 + 2.2 * k); }
        }
        // The rod itself, still going, in the colour it came in.
        f.streak({ at: far, vel: add(vel, on, 700), born: then + 0.05, life: 1.6, len: 26 * big, width: 0.5 * big, tint: v.side === "navy" ? 0xdfeaff : 0xffd8b0, glow: 11 });
        for (let i = 0; i < 70; i++) f.streak({ at: far, vel: add(vel, add(on, d.way(), 0.4), d.span(30, 260)), born: then + 0.05 + d.span(0, 0.16), life: d.span(0.7, 2.6), len: d.span(3, 15), width: d.span(0.15, 0.42) * big, tint: 0xffc890, glow: d.span(4, 13), drag: 0.9 });
        plates(f, d, far, add(vel, on, 34), then + 0.06, 16, 26, 3.2 * big, plate, on);
        f.puff({ at: far, vel, born: then + 0.05, life: 0.25, from: 6 * big, to: 17 * big, kind: "flash", heat: 1, tint: 0xffe2b8, seed: d.next() });
        if (!finds) for (let i = 0; i < 9; i++) f.puff({ at: add(far, d.way(), 3), vel: add(add(vel, on, d.span(8, 60)), d.way(), 9), born: then + 0.06 + i * 0.03, life: d.span(0.9, 2.2), from: 3, to: d.span(11, 24) * big, kind: "fire", heat: 1, seed: d.next() });
        f.lamp({ at: add(far, on, 6), vel, born: then + 0.05, life: 0.7, peak: 2.6, reach: 26, tint: 0xffb878 });
        // Its air goes out of both holes until there is none.
        for (let i = 0; i < 26; i++) { const s = then + 0.1 + i * 0.16, out = i % 2 ? on : add([0, 0, 0], on, -1), p = face(i, s); f.puff({ at: p, vel: add(add(vel, out, d.span(14, 34) * (1 - i / 34)), d.way(), 2), born: s, life: d.span(1, 2.4), from: 1.6, to: d.span(8, 19), kind: i % 7 || finds ? "vent" : "fire", heat: 0.85, seed: d.next() }); }
        // A hull shows so many holes: the slugs of one throw go in by the same one.
        if ("on" in v.to && (!finds || first)) { const h = hulls.get(v.to.on); h?.wound(hole.in, (6 * big) / h.unit, then); h?.wound(hole.out, (11 * big) / h.unit, then + 0.05); }
        continue;
      } else burst(f, d, to, velOf(v.to, then), then, v.gun === "lance" ? 20 : 10, plate, v.gun === "lance");
      if ("on" in v.to && d.next() < (v.gun === "bolt" ? 0.35 : 1)) hulls.get(v.to.on)?.wound(big > 1.5 && v.to.where ? [v.to.where[0] + d.span(-0.12, 0.12), v.to.where[1], v.to.where[2]] : [d.span(-0.7, 0.7), 0.2, d.span(-0.5, 0.5)], (v.gun === "bolt" ? 5 * big : 11) / (hulls.get(v.to.on)?.unit ?? 1), then);
    }
  });
  // A rock coming apart: ground rock squeezed out of the cracks, more each time a piece lets go, and grit the sun catches.
  s.rocks?.forEach((r, i) => {
    if (r.gone === undefined) return;
    const d = dice(8000 + i), hard = (r.hard ?? 1) ** 0.6, t = r.gone, tint = s.ice ? 0xc4dcf0 : 0xb09a80;
    for (let n = 0; n < 110; n++) { const w = d.way(), late = n % 3 ? d.span(0, 1.4) : d.span(1.5, 9); f.puff({ at: add(r.at, w, r.r * d.span(0.25, 0.95)), vel: add([0, 0, 0], w, d.span(1.5, 11) * hard), born: t + late, life: d.span(9, 24), from: r.r * d.span(0.03, 0.1), to: r.r * d.span(0.2, 0.62), kind: "dust", heat: d.span(0.4, 0.85), tint, seed: d.next() }); }
    for (let n = 0; n < 420; n++) { const w = d.way(), z = r.r * d.span(0.002, 0.009); f.shard({ at: add(r.at, w, r.r * d.span(0.3, 0.9)), vel: add([0, 0, 0], w, (4 + 46 * d.next() ** 2.4) * hard), born: t + d.span(0, 1) ** 2 * 7, life: 80, size: [z * 1.4, z, z], spin: d.span(-1, 1), heat: 0, seed: d.next(), tint: 0xa89a8c }); }
  });
  s.ranks?.forEach((r, k) => r.leaves && r.at.forEach((_, i) => {
    const d = dice(6000 + k * 500 + i), t = jumpsAt(r, i), p = rankAt(r, i, t), n: Vec = [Math.cos(r.yaw), 0, -Math.sin(r.yaw)];
    f.puff({ at: p, born: t - 0.05, life: 0.6, from: 50, to: 150, kind: "flash", heat: 0.8, tint: 0xbcd8ff, seed: d.next() });
    for (let j = 0; j < 5; j++) f.streak({ at: add(p, d.way(), 26), vel: add([0, 0, 0], n, 1800), born: t, life: d.span(0.2, 0.5), len: 340, width: 0.8, tint: 0xa8ccff, glow: 6 });
  }));
  s.blasts?.forEach((b, i) => strikeAt(f, dice(700 + i), b, at(b.where, b.at), velOf(b.where, b.at)));
  s.pods?.forEach((p, i) => {
    const d = dice(4000 + i);
    for (let t = p.from + 0.4; t < Math.min(p.until ?? 200, p.from + 200); t += p.every) {
      f.puff({ at: add(add(p.at, p.vel, t), [0, 1.6, 0]), vel: p.vel, born: t, life: 0.5, from: 5, to: 6, kind: "flash", heat: 0.9, tint: p.tint ?? 0xffb060, seed: d.next() });
      f.lamp({ at: add(add(p.at, p.vel, t), [0, 5, 0]), vel: p.vel, born: t, life: 0.45, peak: 1.4, reach: 9, tint: p.tint ?? 0xffb060 });
    }
  });
  s.flights?.forEach((g, k) => {
    for (let i = 0; i < g.count; i++) { const t = diesAt(g, i); if (t === Infinity) continue; const way = g.flock ? flockOf : craftOf, p = way(g, i, t), q = way(g, i, t - 0.1); pop(f, dice(5000 + k * 200 + i), p, [(p[0] - q[0]) * 6, (p[1] - q[1]) * 6, (p[2] - q[2]) * 6], t, 3 + chance(i, 8) * 1.5); }
  });
  for (const a of s.actors) for (const k of a.shield ? s.touches?.filter((k) => k.on === a.id) ?? [] : []) struck.get(a.id)?.push(k);
  for (const h of hulls.values()) for (const m of h.mounts?.all ?? []) m.shots.sort((a, b) => a - b);
  for (const [i, [id, h]] of [...hulls].entries()) { const a = by.get(id); if (a) breath(f, a, h, half(id), i); }
  for (const l of struck.values()) l.sort((a, b) => a.at - b.at);
  return { struck, missiles, booms };
}
/** A film gun's own gas: the charge bursting out of a cannon, and every gun blowing off its over-pressure after a shot. */
function breath(f: Fire, a: Actor, h: HullModel, half: Vec, which: number) {
  const own = { len: h.len, unit: h.unit, half }, mounts = h.mounts;
  if (mounts) for (const [i, m] of mounts.all.entries()) {
    if (!m.film) continue;
    const u = h.unit * m.size, spot = (p: THREE.Vector3, t: number) => placeOn(a, own, [(p.x * h.unit) / half[0], (p.y * h.unit) / half[1], (p.z * h.unit) / half[2]], t);
    const aimed = (on: "arms" | "head", at: Vec, way: Vec, t: number) => { const p = mounts.part(m, t, on, at), v = mounts.part(m, t, on, way, true).normalize(), s = spot(p, t), run = add(spot(p.addScaledVector(v, 100), t), s, -1); return { at: s, way: add([0, 0, 0], run, 1 / (len(run) || 1)) }; };
    let last = -Infinity;
    for (const [n, t0] of (m.works === "phase" ? m.jobs.flatMap((j) => [j.start, j.end]) : m.shots).entries()) {
      const seed = which * 977 + i * 31 + n;
      // A long gun's coils throw without burning anything.
      if (m.works !== "horn") for (const [e, [x, y, z]] of mounts.ends[m.works].entries()) for (const b of blast(m.works, seed + e * 7)) { const s = aimed("arms", [x - b.back, y, z], b.way, t0); f.puff({ at: s.at, vel: add(goes(a, t0), s.way, b.speed * u), born: t0 + b.wait, life: b.life, from: b.from * u, to: b.to * u, kind: "fire", heat: b.heat, seed: chance(seed + e, b.back + 50) }); }
      if (t0 - last < 0.9) continue;
      last = t0;
      for (const [k, w] of steam(m.works, seed).entries()) { const t = t0 + w.wait; if (t > (a.breaks?.at ?? Infinity)) continue; const s = aimed(w.on, w.at, w.way, t); f.puff({ at: s.at, vel: add(goes(a, t), s.way, w.speed * u), born: t, life: w.life, from: w.from * u, to: w.to * u, kind: "vent", heat: 5 * w.thick, tint: 0xe8e4dc, seed: chance(seed, k) }); }
    }
  }
}
function strikeAt(f: Fire, d: Dice, b: Blast, at: Vec, vel: Vec) {
  if (b.kind === "pop") pop(f, d, at, vel, b.at, b.size);
  else if (b.kind === "nuke") {
    burst(f, d, at, vel, b.at, b.size, 0x666666, true);
    f.puff({ at, vel, born: b.at, life: 1.8, from: b.size * 5, to: b.size * 15, kind: "flash", heat: 2.6, tint: 0xffffff, seed: d.next() });
    f.lamp({ at, vel, born: b.at, life: 3.5, peak: 16, reach: b.size * 6, tint: 0xfff2e0 });
  } else if (b.kind === "kill") burst(f, d, at, vel, b.at, b.size, 0x777777, true);
  else hit(f, d, at, vel, b.at, b.size, 0x777777);
}
