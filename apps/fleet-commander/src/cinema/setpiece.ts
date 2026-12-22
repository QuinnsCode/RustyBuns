// A moment of the battle as a short film: the ship it happened to at the middle, at its own heading and with its own
// damage, the ships and wings round it where they really are, the guns that are in reach firing. `setPiece` answers
// the staging (staging.ts) and the shot list the Director plays; the battle waits under it, as it does under a scene.
//
// One cheat, the one a long lens makes: this map's ships fight thousands of units apart, so a ship's bearing is true
// and its distance is drawn in (`near`), or every shot would be of one ship and a dark sky.
import type { ShipKind } from "../names.ts";
import { HULL, alive, flagship, gunRange, type Ship, type World } from "../sim/world.ts";
import { DEATHS } from "./bake.ts";
import type { Vec } from "./fx.ts";
import { CORE_GRADE, CORE_SKY } from "./films/core.ts";
import type { Moment } from "./moments.ts";
import { chance, type Actor, type Flight, type Sky, type Staging, type Volley } from "./staging.ts";

/** Half a hull's length as the battle draws it, near enough to frame it by. */
const HALF: Record<ShipKind, number> = { dreadnought: 235, destroyer: 95, frigate: 45, sensor: 47, corvette: 33, cruiser: 85, carrier: 83, station: 85, bulwark: 95, minelayer: 52, tender: 60 };
/** Souls aboard, for the line on the radio. */
const CREW: Record<ShipKind, number> = { dreadnought: 4100, destroyer: 806, frigate: 162, sensor: 90, corvette: 41, cruiser: 540, carrier: 1230, station: 2300, bulwark: 610, minelayer: 120, tender: 74 };
const MOST_SHIPS = 9, MOST_WINGS = 5;

/** How far off a ship is drawn, for how far off it is. */
export const near = (d: number) => Math.min(d, 250 + 620 * (1 - Math.exp(-d / 5000)));

const SKIES: readonly Sky[] = [
  { deep: "#030509", dust: "#1b2738", glow: "#0d1a2a", sun: [0.4, 0.45, 0.6], sunTint: "#fff0dc", fill: 0.28 },
  { deep: "#04060a", dust: "#2c1e14", glow: "#1a0e08", sun: [-0.5, 0.4, 0.55], sunTint: "#ffd9a8", sunSize: 1.4, fill: 0.28 },
  { deep: "#030608", dust: "#12302e", glow: "#0a201c", sun: [0.55, 0.5, 0.35], sunTint: "#eafff2", fill: 0.28 },
  { deep: "#05040a", dust: "#2a1c38", glow: "#180c22", sun: [-0.35, 0.55, 0.6], sunTint: "#f4e4ff", fill: 0.28 },
];
const LANDS = [["#5b6b3c", "#123a5c", "#6fb4ff"], ["#8a5a34", "#3c2418", "#ffb072"], ["#6e7a80", "#2c4a58", "#9fd8ff"], ["#7a4030", "#201418", "#ff8a5a"]] as const;

type Say = readonly [at: number, who: string, text: string];
/** What the radio says, by what happened and whose ship it was. One of each list, by the ship. */
function talk(m: Moment, s: Ship, w: World): Say[] {
  const n = s.name, ours = s.side === "navy", pick = <T>(l: readonly T[]): T => l[s.id % l.length]!, crew = CREW[s.kind], flag = s.id === w.flagship;
  if (m.kind === "lost") {
    if (flag) return [[1, n, "All hands. It's been an honour. Get to the pods."], [5.2, "Fleet", `The ${n} is gone. The Commander was aboard.`]];
    if (ours) return pick<Say[]>([
      [[0.8, n, "She's going. Tell them we held."], [4.6, "Comms", `That was the ${n}. ${crew} aboard.`]],
      [[0.8, n, "Reactor's away from us. Somebody get the aft crew out."], [4.6, "Comms", `No pods from the ${n}. ${crew} aboard.`]],
      [[0.8, n, "It's all right. We can see the others from here."], [4.6, "Captain Marrow", `The ${n}, Commander. I'll write to them.`]],
    ]);
    if (s.kind === "tender") return [[4.4, "Tactical", `There goes their supper. The ${n} is gone.`]];
    return pick<Say[]>([
      [[0.8, n, "Keep firing. Keep firing until it's dark."], [4.6, "Tactical", `The ${n} is breaking up.`]],
      [[0.8, n, "Tell Lumaria we saw the Core from here."], [4.6, "Tactical", `The ${n} is gone. ${crew} aboard.`]],
      [[4.4, "Captain Marrow", `That was the ${n}. Don't cheer. Next.`]],
    ]);
  }
  if (m.kind === "mine") return ours ? [[0.5, "Sensors", "That's not debris. Mines. Mines, dead ahead!"], [3.2, "Damage control", `The ${n} is open to space, decks four to nine.`]] : [[3, "Tactical", `The ${n} just found a mine. One of ours, I hope.`]];
  if (m.kind === "strike") return ours
    ? [[0.3, "Sensors", "Torpedoes, close! All hands, brace!"], [3.6, "Damage control", `${flag ? "We're" : `The ${n} is`} holed on five decks. Still flying. I don't know how.`]]
    : pick<Say[]>([
      [[0.2, "Maul lead", "Fish away. Break, break, break!"], [3.6, "Tactical", `Hits. All of them. Look at the ${n}.`]],
      [[0.2, "Maul lead", "Hold it. Hold it. Now! Get out from under!"], [3.8, "Flight", `That's how you knock on the ${n}'s door.`]],
    ]);
  if (m.kind === "charge") return [[0.6, "Damage control", `There's somebody on our hull. The ${n}, there's somebody on our hull!`], [4, "Captain Marrow", "Sappers. They walked it over by hand."]];
  return ours ? [[0.8, flag ? "Helm" : n, flag ? "She's answering slow, Commander." : `This is the ${n}. We're still here. Mostly.`], [3.6, "Damage control", "Fires on six decks. We're sealing them with people inside."]] : [[3, "Tactical", `The ${n} is burning. She's still shooting.`]];
}

/** The set piece for `m`: its staging, and its shot list (the shape scenes/*.json has). */
export function setPiece(w: World, m: Moment): { staging: Staging; list: object } | null {
  const s = w.ships.find((o) => o.id === m.ship);
  if (!s) return null;
  const half = HALF[s.kind], long = half * 2, seed = s.id * 7 + Math.floor(w.t);
  const seconds = m.kind === "lost" ? 8 : 6;
  /** The world's second it happens at. */
  const go = m.kind === "lost" ? 2.6 : m.kind === "crippled" ? 1.4 : m.kind === "strike" ? 2 : 1.7;

  // ---- who is there
  const others = w.ships.filter((o) => !o.dead && o !== s && !o.docked).map((o) => ({ o, d: Math.hypot(o.x - s.x, o.z - s.z) })).sort((a, b) => a.d - b.d);
  const placed: { o: Ship; x: number; y: number; z: number }[] = [{ o: s, x: 0, y: 0, z: 0 }];
  const foe = others.find(({ o }) => o.side !== s.side)?.o ?? flagship(w) ?? s;
  // Toward whoever is doing this to it: the camera sits across the ship from them, so their fire comes at the lens.
  const to = foe === s ? s.a + 1 : Math.atan2(foe.z - s.z, foe.x - s.x), ahead: Vec = [Math.cos(s.a), 0, Math.sin(s.a)];
  let side: Vec = [-ahead[2], 0, ahead[0]];
  if (side[0] * Math.cos(to) + side[2] * Math.sin(to) > 0) side = [-side[0], 0, -side[2]];
  /** A place by the ship: along its nose, up, and out on the camera's side, in half lengths. */
  const by = (along: number, up: number, out: number): Vec => [ahead[0] * along * half + side[0] * out * half, up * half, ahead[2] * along * half + side[2] * out * half];
  const eyes = m.kind === "lost" ? [by(1.5, 0.3, 1.1), by(-0.5, 0.75, 2.9), by(0.6, 0.5, 3.6)] : m.kind === "strike" ? [by(0.5, 0.35, 4.2), by(0.9, 0.35, 2.1), by(-0.9, 0.7, 3)] : [by(1.7, 0.25, 1), by(0.2, 0.5, 2.5), by(-0.9, 0.7, 3)];
  const clear = (x: number, z: number, r: number) => eyes.every((e) => {
    // Nothing between the lens and the ship, nor the lens inside a hull.
    const k = Math.max(0, Math.min(1.35, (x * e[0] + z * e[2]) / (e[0] ** 2 + e[2] ** 2)));
    return Math.hypot(x - e[0] * k, z - e[2] * k) > r * 0.9 + (k > 0.25 ? 14 : 0);
  });
  for (const { o, d } of others) {
    if (placed.length >= MOST_SHIPS) break;
    const a = Math.atan2(o.z - s.z, o.x - s.x), y = (chance(o.id, 3) - 0.5) * 130, r = HALF[o.kind];
    let far = Math.max(near(d), half + r * 1.3);
    const hits = () => placed.some((p) => Math.hypot(p.x - Math.cos(a) * far, p.z - Math.sin(a) * far) < (HALF[p.o.kind] + r) * 0.9);
    for (let i = 0; i < 12 && hits(); i++) far += 70;
    const x = Math.cos(a) * far, z = Math.sin(a) * far;
    if (!hits() && clear(x, z, r)) placed.push({ o, x, y, z });
  }
  const drift = (o: Ship): Vec => { const v = Math.min(7, 1.5 + o.v * 0.03); return [Math.cos(o.a) * v, 0, Math.sin(o.a) * v]; };
  const id = (o: Ship) => (o === s ? "focus" : `s${o.id}`);
  const cuts = [-0.24 - chance(seed, 1) * 0.12, 0.16 + chance(seed, 2) * 0.16];
  const actors = placed.map(({ o, x, y, z }): Actor => {
    // What it has taken shows on it: one old wound for each sixth of its hull gone.
    const worn = Math.min(5, Math.round((1 - Math.max(0, o.hull) / o.hullMax) * 6)), wounds: { at: number; where: Vec; size: number; quiet?: boolean }[] = [];
    for (let i = 0; i < worn; i++) wounds.push({ at: -4 - i * 5, where: [(chance(o.id, 10 + i) - 0.5) * 1.5, 0.3, (chance(o.id, 20 + i) - 0.5) * 1.2], size: HALF[o.kind] * (0.09 + chance(o.id, 30 + i) * 0.07), quiet: true });
    const it: Actor = { id: id(o), kind: o.kind, at: o === s ? [0, 0, 0] : [x, y, z], vel: o === s ? [0, 0, 0] : drift(o), turn: [-o.a, 0, (chance(o.id, 5) - 0.5) * 0.12], drive: o.v > 0 ? 0.65 : 0.12, wounds };
    if (o !== s) return it;
    if (m.kind === "lost") return { ...it, dark: go - 0.5, breaks: { at: go, cuts, apart: 1.25, lead: 2.4, how: DEATHS[s.id % DEATHS.length]! } };
    const face = side[0] * -ahead[2] + side[2] * ahead[0] > 0 ? 1 : -1, big = half * 0.2;
    if (m.kind === "mine") wounds.push({ at: go, where: [0.62, 0, face * 0.4], size: big }, { at: go + 0.5, where: [0.3, 0.1, face * 0.5], size: big * 0.7 });
    if (m.kind === "charge") for (let i = 0; i < 3; i++) wounds.push({ at: go + i * 0.55, where: [0.35 - i * 0.4, 0.2, face * 0.45], size: big * (0.7 + i * 0.2) });
    if (m.kind === "strike") for (let i = 0; i < 5; i++) wounds.push({ at: go + i * 0.2, where: [0.45 - i * 0.24, 0.15, face * 0.45], size: big * (0.6 + chance(seed, i) * 0.4) });
    if (m.kind === "crippled") for (let i = 0; i < 5; i++) wounds.push({ at: go + i * 0.42, where: [0.6 - i * 0.28, 0.25, face * (0.2 + chance(seed, i) * 0.4)], size: big * (0.45 + chance(seed, i + 9) * 0.5) });
    return it;
  });

  // ---- the crossfire: every gun with a foe in reach has one
  const volleys: Volley[] = [];
  for (const p of placed) {
    const { o } = p, h = HALF[o.kind];
    if (HULL[o.kind].guns > 0) {
      const foes = placed.filter((q) => q.o.side !== o.side && Math.hypot(q.o.x - o.x, q.o.z - o.z) < gunRange(w, o) * 1.25).sort((a, b) => Number(b.o === s) - Number(a.o === s) || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      foes.slice(0, 2).forEach((q, i) => volleys.push({ from: { on: id(o), where: [0.5 - i * 0.7, 0.35, 0.2] }, to: { on: id(q.o) }, gun: "bolt", side: o.side, start: -1.2 + chance(o.id, i) * 0.8, end: o === s && m.kind === "lost" ? go : seconds + 2, every: Math.max(0.16, 26 / h) * (i ? 1.8 : 1), spread: [HALF[q.o.kind] * 0.7, 8, HALF[q.o.kind] * 0.4], miss: q.o !== s && i > 0 }));
    }
  }

  // ---- the wings, crossing past it
  const flights: Flight[] = [], wings = w.wings.filter((g) => (g.state === "out" || g.state === "returning") && alive(g).length).map((g) => ({ g, d: Math.hypot(g.x - s.x, g.z - s.z) })).sort((a, b) => a.d - b.d).slice(0, MOST_WINGS);
  wings.forEach(({ g, d }, i) => {
    const a = Math.atan2(g.z - s.z, g.x - s.x), r = Math.min(near(d), long * 1.6 + 60), count = Math.min(8, alive(g).length), y = half * (0.5 + chance(g.id, 2) * 0.5) * (i % 2 ? -0.8 : 1), off = long * (0.5 + chance(g.id, 1) * 0.5) * (i % 2 ? 1 : -1);
    const from: Vec = [Math.cos(a) * r, y, Math.sin(a) * r], mid: Vec = [-Math.sin(a) * off, y * 0.75, Math.cos(a) * off], out: Vec = [-Math.cos(a) * r * 1.1 - Math.sin(a) * off * 1.4, y * 1.3, -Math.sin(a) * r * 1.1 + Math.cos(a) * off * 1.4];
    flights.push({ id: `w${g.id}`, side: g.side, role: g.role, count, spread: [16, 7, 16], path: [[-1, ...from], [2.4, ...mid], [6.5, ...out]], ...(count > 2 && placed.some((p) => p.o.side !== g.side) ? { lost: { count: Math.ceil(count / 3), from: 1, to: seconds } } : {}) });
  });
  // The run that did it: in past the lens on the camera's side, their torpedoes gone, and up over the hull.
  if (m.kind === "strike") {
    const by3 = (t: number, along: number, up: number, out: number) => [t, ...by(along, up, out)] as const;
    flights.length = Math.min(flights.length, MOST_WINGS - 1);
    flights.unshift({ id: "run", side: s.side === "navy" ? "rim" : "navy", role: "bomber", count: 7, spread: [half * 0.42, half * 0.12, half * 0.42], path: [by3(-1, 0.4, 0.55, 7.5), by3(0.7, 0.3, 0.3, 3.4), by3(1.9, 0.1, 0.7, 1.2), by3(3.2, -0.3, 1.5, -1.6), by3(6.5, -1.6, 2.2, -7)], lost: { count: 2, from: 0.8, to: 1.8 } });
    volleys.push({ from: by(0.3, 0.2, 2.7), to: { on: "focus", where: [0, 0.05, 0] }, gun: "torp", side: s.side === "navy" ? "rim" : "navy", start: 0.5, end: 1.1, every: 0.09, spread: [half * 0.6, 4, half * 0.3] });
  }
  // Point defence at the first enemy wing over it.
  const over = flights.find((f) => f.side !== s.side);
  if (over && HULL[s.kind].pd) for (const where of [[0.4, 0.4, 0.4], [-0.4, 0.4, -0.3]] as const) volleys.push({ from: { on: "focus", where: [...where] }, to: [over.path[1]![1], over.path[1]![2], over.path[1]![3]], gun: "pdc", side: s.side, start: 0.2, end: m.kind === "lost" ? go : seconds, every: 0.05, spread: [18, 10, 18] });

  // ---- what happens
  const nose = by(0.92, -0.04, 0.16), blasts: NonNullable<Staging["blasts"]>[number][] = [];
  if (m.kind === "mine") blasts.push({ at: go, where: nose, size: Math.max(10, half * 0.16), kind: "kill" });
  if (m.kind === "charge") for (let i = 0; i < 3; i++) blasts.push({ at: go + i * 0.55, where: by(0.35 - i * 0.4, 0.05, 0.3), size: Math.max(7, half * (0.09 + i * 0.03)), kind: "kill" });
  if (m.kind === "strike") blasts.push({ at: go + 0.9, where: by(-0.2, 0.1, 0.35), size: Math.max(9, half * 0.15), kind: "kill" });
  if (m.kind === "crippled") blasts.push({ at: go + 1.7, where: by(-0.55, 0.12, 0.25), size: Math.max(8, half * 0.12), kind: "kill" });
  // The rest of the field, lamps blinking red.
  const pods = m.kind === "mine" ? Array.from({ length: 9 }, (_, i) => ({ id: `mine${i}`, at: by(1.2 + chance(i, 1) * 2.4, (chance(i, 2) - 0.5) * 1.2, (chance(i, 3) - 0.35) * 2.6), vel: [0, 0, 0] as Vec, from: -2, every: 0.9 + chance(i, 4) * 0.5, tint: "#ff3020", ...(i ? {} : { at: nose, until: go, gone: go }) })) : [];

  const near5 = Math.abs(Math.round(w.planet.x)) % 4, land = LANDS[near5]!, at = w.planet.r ? Math.atan2(w.planet.z - s.z, w.planet.x - s.x) : 0, core = w.planet.name === "Evercore";
  const staging: Staging = {
    sky: core ? CORE_SKY : SKIES[near5]!, ...(core ? { grade: CORE_GRADE } : {}), hand: 0.75,
    ...(w.planet.r && !w.field ? { world: { at: [Math.cos(at) * 4300, -2300, Math.sin(at) * 4300], r: 2500, land: land[0], sea: land[1], air: land[2], seed: near5 + 1.7, burning: 0.4 } } : {}),
    actors, volleys, flights, blasts, pods,
    wreck: [{ at: [0, 0, 0], spread: [600, 160, 600], count: 90, size: 5, side: "rim" }, { at: [0, 0, 0], spread: [500, 120, 500], count: 60, size: 5, side: "navy" }],
  };

  const look = by(0, 0, 0), dolly = (secs: number, from: Vec, end: Vec, at: Vec, lens: number | [number, number], slow?: number) => ({ shot: "dolly", seconds: secs, from, to: end, look: at, lens, ...(slow ? { slow } : {}) });
  const [a, b, c] = eyes as [Vec, Vec, Vec], pull = (v: Vec, k: number): Vec => [v[0] * k, v[1] * k, v[2] * k];
  const takes = m.kind === "lost"
    ? [dolly(2.2, a, pull(a, 0.86), by(-0.1, 0.05, 0), 42), dolly(3, b, pull(b, 1.12), look, 44, 0.55), dolly(2.8, c, pull(c, 0.9), look, [42, 36], 0.7)]
    : m.kind === "strike" ? [dolly(1.6, a, pull(a, 0.8), look, 46), dolly(2.6, b, pull(b, 1.12), look, 46, 0.5), dolly(1.8, c, pull(c, 0.92), look, 40)]
    : [dolly(1.4, a, pull(a, 0.9), m.kind === "mine" ? nose : by(0.2, 0, 0), 42), dolly(2.6, b, pull(b, 1.08), by(m.kind === "mine" ? 0.5 : 0, 0, 0), 44, 0.5), dolly(2, c, pull(c, 0.92), look, 40)];
  const says = talk(m, s, w).filter(([t]) => t < seconds - 0.8);
  return {
    staging,
    list: {
      id: `live-${s.id}-${m.kind}`, about: `${s.name}: ${m.kind}`, seconds, cast: {}, assets: { "set.war": "war.origin" }, takes,
      events: says.map(([t, who, text], i) => ({ at: t, line: { who, text }, seconds: Math.min(3.2, (says[i + 1]?.[0] ?? seconds) - t - 0.1) })),
    },
  };
}
