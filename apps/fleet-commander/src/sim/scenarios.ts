// The battles: who is where when the fleet drops out of hyperspace. Every battle is fought in a planet's gravity well,
// where stations and bases sit, with a hyperspace lane's mouth off to one side that the Liberation's reinforcements come
// through. The quick battle is the assault on a Lumidian base; the Armada puts you a level up, on a dreadnought whose
// destroyers each run their own wings.
import type { Role } from "../names.ts";
import { pickAnomalies, setTraps, type Chart } from "./anomalies.ts";
import { layGround, type GroundPlan } from "./ground.ts";
import { BIG, ON_DECK, START_SUPPLY, addShip, addWing, emptyWorld, nextCall, rand, say, spool, type Wave, type World } from "./world.ts";

/** The battles' charts, laid out on the big map (#6823). */
const K = BIG.spread;

/** What the fleet brings in from the campaign: the flagship's hull (0..1) and its wings' craft. */
/** `reserve`: spare craft in the flagship's hangar, to rebuild a wing that is wiped out. */
export interface Fleet { hull: number; reserve: number; wings: { role: Role; craft: number }[] }

export const FULL_FLEET: Fleet = {
  hull: 1,
  reserve: 10,
  wings: [
    { role: "interceptor", craft: 6 }, { role: "interceptor", craft: 6 },
    { role: "bomber", craft: 5 }, { role: "bomber", craft: 5 },
    { role: "escort", craft: 5 }, { role: "escort", craft: 5 },
  ],
};

/** Seconds before the Liberation flagship (its first carrier) can jump. */
export const JUMP = { battle: 280, armada: 390 };

/** A finished base at strength 2, in points. It outlasts the jump: a flagship that never launches can have the bastion
 *  down by 178 s and be raking by 240 s, and this takes its guns 50 s, so the carrier is away first (#8449). */
const BASE = 4000;

export type BattleKind = "assault" | "seize" | "strike";

export interface BattleSpec {
  seed: number; kind: BattleKind;
  /** 1 a picket, 2 a base, 3 a fortress world. */
  strength: number;
  planet?: string;
  fleet?: Fleet;
  temper?: World["rimTemper"];
  /** Where the lane exits, mine belts and moons are; `QUICK_GROUND` when left out, null for open space. */
  ground?: GroundPlan | null;
}

const at = (x: number, z: number) => ({ x: x * K, z: z * K });
/** The quick battle's ground: the Liberation's belt across the north flank with one path through it, a moon
 *  before it to wait behind on the way there, and an exit behind each line. The straight road south of it is open. */
export const QUICK_GROUND: GroundPlan = {
  exits: { navy: at(-1750, 0), rim: at(1750, 640) },
  belts: [{ side: "rim", a: at(-350, -1080), b: at(-450, -160), paths: [{ at: 0.4 }] }],
  bodies: [{ name: "Byrne's moon", ...at(-740, -900), r: 1300 }],
};
/** The Armada's: a longer belt of theirs with two paths, a short one of yours on the south flank, and two moons. */
export const ARMADA_GROUND: GroundPlan = {
  exits: { navy: at(-2400, 0), rim: at(2400, 760) },
  belts: [
    { side: "rim", a: at(-330, -900), b: at(-370, 860), paths: [{ at: 0.24 }, { at: 0.74 }] },
    { side: "navy", a: at(-900, 1050), b: at(-820, 1650), paths: [{ at: 0.5 }] },
  ],
  bodies: [{ name: "Corvanth's near moon", ...at(-450, -1300), r: 1500 }, { name: "Corvanth's far moon", ...at(850, 1350), r: 1200 }],
};

/** Where each chart has room for an anomaly: off the straight road, clear of the belts, the moons and the lines. */
export const QUICK_CHART: Chart = { spots: [at(-200, 440), at(230, -680), at(330, 930), at(-840, 720)], sun: at(-100, -1500) };
export const ARMADA_CHART: Chart = { spots: [at(240, 330), at(330, -1150), at(80, 1500), at(-950, -1050)], sun: at(0, -2150) };
/** The quick battle's ground and the Armada's with the anomalies this seed puts on it. */
export const quickGround = (seed: number): GroundPlan => ({ ...QUICK_GROUND, anomalies: pickAnomalies(seed, QUICK_CHART) });
export const armadaGround = (seed: number): GroundPlan => ({ ...ARMADA_GROUND, anomalies: pickAnomalies(seed ^ 0x41726d61, ARMADA_CHART) });

export const TEMPERS: World["rimTemper"][] = ["zealot", "pragmatist", "cagey"];

/** A battle over a world. assault: a Lumidian base under a bastion; seize: a resource world with a picket; strike: a base
 *  still being built (no bastion yet, its base half done). */
export function battle(spec: BattleSpec): World {
  const w = emptyWorld(spec.seed);
  w.scale = BIG;
  w.hunt = true;
  const fleet = spec.fleet ?? FULL_FLEET;
  w.rimTemper = spec.temper ?? TEMPERS[Math.floor(rand(w) * 3)];
  // A cagey captain probes and falls back here, and not yet in the Chase (#6892).
  w.cageyProbes = true;
  w.supply = { navy: START_SUPPLY, rim: START_SUPPLY };
  w.planet = { name: spec.planet ?? "Byrne", x: 1400 * K, z: 0, r: 420, base: BASE * (spec.kind === "strike" ? 0.45 : spec.kind === "seize" ? 0.6 : 1) * (0.7 + spec.strength * 0.15), baseMax: 0 };
  w.planet.baseMax = w.planet.base;
  w.lane = { x: -150 * K, z: 1250 * K };
  const ground = spec.ground === undefined ? QUICK_GROUND : spec.ground;
  if (ground) w.ground = layGround(ground);

  const fl = addShip(w, "navy", "destroyer", "Relentless", -1300 * K, 0, 0, false);
  fl.hull = fl.hullMax * fleet.hull;
  fl.reserve = fleet.reserve;
  w.flagship = fl.id;
  const fr = addShip(w, "navy", "frigate", "Anchor", -1250 * K, 320 * K, 0, false);
  fr.order = { k: "hold" };
  fleet.wings.forEach((f) => { if (f.craft > 0) addWing(w, fl, f.role, nextCall(w, "navy"), f.craft, ON_DECK); });

  const st = spec.strength;
  if (spec.kind === "assault") {
    const bastion = addShip(w, "rim", "station", "Bastion of " + w.planet.name, 980 * K, -380 * K, Math.PI, true);
    addWing(w, bastion, "interceptor", nextCall(w, "rim"), 5, ON_DECK);
    bastion.reserve = 5 * st;
  }
  const cruiser = addShip(w, "rim", "cruiser", "Defiance", 720 * K, 160 * K, Math.PI, true);
  addWing(w, cruiser, "escort", nextCall(w, "rim"), 4, ON_DECK);
  if (st >= 2 || spec.kind !== "strike") {
    const carrier = addShip(w, "rim", "carrier", "Hearthfire", 1080 * K, 480 * K, Math.PI, true);
    carrier.reserve = 6 * st;
    spool(carrier, JUMP.battle);
    addWing(w, carrier, "interceptor", nextCall(w, "rim"), 5, ON_DECK);
    addWing(w, carrier, "bomber", nextCall(w, "rim"), 4, ON_DECK);
    if (st >= 3) addWing(w, carrier, "bomber", nextCall(w, "rim"), 4, ON_DECK);
  }
  for (let i = 0; i < st; i++) {
    const c = addShip(w, "rim", "corvette", ["Free Wind", "Unbowed", "Kindred"][i], (600 + i * 40) * K, (-120 + i * 420) * K, Math.PI, true);
    if (i === 0 && spec.kind !== "seize") addWing(w, c, "interceptor", nextCall(w, "rim"), 4, ON_DECK);
  }
  const waves: Wave[] = [{ at: 80, done: false, ships: [{ kind: "corvette", wings: ["interceptor"] }, { kind: "cruiser", wings: ["bomber"] }] }];
  if (st >= 2) waves.push({ at: 170, done: false, ships: [{ kind: "corvette", wings: ["escort"] }, { kind: "corvette", wings: [] }] });
  if (spec.kind === "seize") waves.length = 1;
  w.waves = waves;
  setTraps(w);
  say(w, "navy", "Helm", `Out of hyperspace over ${w.planet.name}. The Liberation is waiting.`);
  say(w, "navy", "Sensors", `A hyperspace lane opens to the south. Expect them to reinforce through it in ${waves[0].at} seconds.`);
  return w;
}

/** The quick battle: a full fleet against a Lumidian base. */
export const quick = (seed: number) => battle({ seed, kind: "assault", strength: 2, ground: quickGround(seed) });

/** One level up: a dreadnought whose three destroyers are captained for you. You set each one's target and
 *  doctrine, they call plays for their own wings. */
export function armada(seed: number, ground: GroundPlan | null = armadaGround(seed)): World {
  const w = emptyWorld(seed, "armada");
  w.supply = { navy: START_SUPPLY, rim: START_SUPPLY };
  w.scale = BIG;
  w.hunt = true;
  w.rimTemper = TEMPERS[Math.floor(rand(w) * 3)];
  w.planet = { name: "Corvanth", x: 1900 * K, z: 0, r: 560, base: 6000, baseMax: 6000 };
  w.lane = { x: -200 * K, z: 1700 * K };
  if (ground) w.ground = layGround(ground);
  w.limit = 600;
  const sov = addShip(w, "navy", "dreadnought", "Sovereign", -1900 * K, 0, 0, false);
  w.flagship = sov.id;
  sov.reserve = 8;
  addWing(w, sov, "interceptor", nextCall(w, "navy"), 6, ON_DECK);
  addWing(w, sov, "escort", nextCall(w, "navy"), 6, ON_DECK);
  const names = ["Relentless", "Vigil", "Austere"];
  names.forEach((n, i) => {
    const d = addShip(w, "navy", "destroyer", n, -1500 * K, (i - 1) * 620 * K, 0, true);
    d.boss = sov.id; d.doctrine = "steady"; d.reserve = 6;
    (["interceptor", "bomber", "escort"] as Role[]).forEach((r) => addWing(w, d, r, nextCall(w, "navy"), r === "bomber" ? 5 : 5, ON_DECK));
  });
  const fr = addShip(w, "navy", "frigate", "Anchor", -1600 * K, 900 * K, 0, false);
  fr.order = { k: "hold" };

  const bastion = addShip(w, "rim", "station", "Bastion of Corvanth", 1400 * K, -520 * K, Math.PI, true);
  addWing(w, bastion, "interceptor", nextCall(w, "rim"), 5, ON_DECK);
  addWing(w, bastion, "escort", nextCall(w, "rim"), 5, ON_DECK);
  [[1050, 250], [1150, -150]].forEach(([x, z], i) => {
    const c = addShip(w, "rim", "cruiser", ["Defiance", "Stonebreak"][i], x * K, z * K, Math.PI, true);
    addWing(w, c, "escort", nextCall(w, "rim"), 4, ON_DECK);
  });
  [[1500, 600], [1650, -700]].forEach(([x, z], i) => {
    const c = addShip(w, "rim", "carrier", ["Hearthfire", "Open Hand"][i], x * K, z * K, Math.PI, true);
    c.reserve = 12;
    if (!i) spool(c, JUMP.armada);
    addWing(w, c, "interceptor", nextCall(w, "rim"), 5, ON_DECK);
    addWing(w, c, "bomber", nextCall(w, "rim"), 4, ON_DECK);
    addWing(w, c, "bomber", nextCall(w, "rim"), 4, ON_DECK);
  });
  for (let i = 0; i < 4; i++) addShip(w, "rim", "corvette", ["Free Wind", "Unbowed", "Kindred", "Long Night"][i], (900 + (i % 2) * 80) * K, (-600 + i * 400) * K, Math.PI, true);
  w.waves = [
    { at: 90, done: false, ships: [{ kind: "cruiser", wings: ["bomber"] }, { kind: "corvette", wings: ["interceptor"] }, { kind: "corvette", wings: [] }] },
    { at: 200, done: false, ships: [{ kind: "carrier", wings: ["bomber", "interceptor"] }, { kind: "corvette", wings: ["escort"] }] },
  ];
  setTraps(w);
  say(w, "navy", "Fleet", "The Sovereign and her destroyers are out of hyperspace over Corvanth.");
  return w;
}
