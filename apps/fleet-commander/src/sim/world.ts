// The battle: plain data and one `step`, no DOM, no three.js. Capital ships turn slowly and trade broadsides, wings of
// fighters fly in formation and break to dogfight, torpedoes are real things point defence can shoot down, and a
// planet's base burns when a ship rakes it. Everything random reads `w.rng`, so a seed and a list of orders replay
// the same battle (tests, a replay, a lockstep co-op game later).
//
// Units: one unit is about a metre at the scale the camera shows (a destroyer is 180 long), seconds for time.
// The plane is (x, z); a heading `a` points along (cos a, sin a).
import * as dm from "@rustybuns/util/dmath";
import { clamp, len, nextRandom } from "@rustybuns/util";
import type { Pending } from "./plays.ts";
import { stepSappers, type Sapper } from "./sappers.ts";
import { WRECK, coverAt, inside, skirt } from "./anomalies.ts";
import { BELT, EXIT, mined, offMines, wayRound, type Ground } from "./ground.ts";
import { TENDER_NAMES, WING_CALLS, type Role, type ShipKind, type Side } from "../names.ts";

/** How hard a wing goes at what it is told to: the one place eagerness lives (#6866). Every order carries one.
 *  - `probe`: in, feel them out, and fall back early, with few losses;
 *  - `steady`: press a while, and break off once it is going badly;
 *  - `allin`: never break off.
 *  `len` is how long it presses once it is in contact (s), `loss` the share of its craft it will lose before it breaks
 *  off (1: all of them). `engage` is how far it reaches for a fight, `hit` what its guns do, `taken` what it takes
 *  (a wing going all in flies into the guns), `react` how fast a zone wing jumps on what flies into its field. */
export const PUSHES = ["probe", "steady", "allin"] as const;
export type Push = (typeof PUSHES)[number];
export const PUSH: Record<Push, { len: number; loss: number; engage: number; hit: number; taken: number; react: number }> = {
  probe: { len: 20, loss: 0.25, engage: 170, hit: 0.85, taken: 0.75, react: 2.5 },
  steady: { len: 60, loss: 0.5, engage: 250, hit: 1, taken: 1, react: 3 },
  allin: { len: Infinity, loss: 1, engage: 360, hit: 1.25, taken: 1.15, react: 3.5 },
};
export type Formation = "tight" | "screen" | "loose";
export type Approach = "direct" | "left" | "right" | "rear";
/** How high a wing flies over the flat table: -1 low, 0 level (where every capital ship sits), 1 high. */
export type Layer = -1 | 0 | 1;
export const LAYERS = ["low", "level", "high"] as const;
export type LayerName = (typeof LAYERS)[number];
export const layerOf = (n: LayerName): Layer => (n === "low" ? -1 : n === "high" ? 1 : 0);
export const layerName = (l: number): LayerName => (l < 0 ? "low" : l > 0 ? "high" : "level");
/** The layers' rules, one a line:
 *  - craft dogfight in their own layer, or one layer apart at half effect (`touch`);
 *  - a zone covers its own layer, and half of the layers next to it (`touch` again);
 *  - a torpedo from low, under a carrier's belly, slips past `belly` of her point defence;
 *  - a high wing's sensors reach `sees` times as far.
 *  A wing takes `shift` s to climb or dive one layer. */
export const LAYER = { shift: 2, belly: 0.5, sees: 1.25 };
/** How much two things at heights `a` and `b` touch: 1 in one layer, 0.5 a layer apart, 0 two apart. */
export const touch = (a: number, b: number) => { const d = Math.abs(Math.round(a) - Math.round(b)); return d === 0 ? 1 : d === 1 ? 0.5 : 0; };
/** How a captain (the AI, or a subordinate of yours) runs a ship and its wings. */
export type Doctrine = "press" | "steady" | "shield";

export type ShipOrder =
  | { k: "hold" }
  /** Go to a point, by way of `via` (a route drawn round a gravity well: the slingshot). */
  | { k: "move"; x: number; z: number; via?: { x: number; z: number }[] | undefined }
  /** Close to gun range and turn broadside to it (broadside: hold the turn even if it means taking fire). */
  | { k: "engage"; target: number; broadside: boolean }
  /** Bombard the base on the planet's surface from low orbit. Guns on the land are guns not on ships. */
  | { k: "rake" }
  /** Sit on the hyperspace lane's mouth: the interdictor's well pulls reinforcements out short. */
  | { k: "lane" }
  /** Put the hull between a thing (a ship, or -1 the planet) and whoever threatens it. */
  | { k: "guard"; target: number }
  /** Pass a waypoint first (a flank), then engage. */
  | { k: "flank"; target: number; wx: number; wz: number; reached: boolean };

export type WingOrder =
  | { k: "attack"; target: number; targetIs: "ship" | "wing" }
  | { k: "escort"; target: number; targetIs: "ship" | "wing" }
  | { k: "patrol"; x: number; z: number }
  /** Zone defense: put out a field of coverage from an anchor `out` from the flagship on bearing `a` (it rides with
   *  the flagship), a lobe stretched along the threat `axis`. `on` is the enemy wing the field has picked up (0:
   *  none). See `coverage`. A band of a shape (see `shape.ts`) also has the `press` triggers that send it chasing,
   *  not before `rest`, and the danger man marks their bombers from it. */
  | ZoneOrder
  /** Man defense: shadow one enemy wing wherever it goes. Lost from sight (or gone), it holds a zone where it is.
   *  A press (or the danger man) has its band to go `back` to, at `until` at the latest. */
  | { k: "man"; target: number; back?: ZoneOrder; until?: number }
  | { k: "return" };

/** What sends a zonal wing out of its band to chase for `PRESS.len` s: an enemy bomber in its band, an enemy wing
 *  in its band with no friend near it, a wing just off their carrier's deck. */
export const TRIGGERS = ["bomber", "alone", "launch"] as const;
export type Trigger = (typeof TRIGGERS)[number];
/** `layer`: the layer the zone is held in (none: wherever the wing is). */
export type ZoneOrder = { k: "zone"; a: number; out: number; axis: number; on: number; press?: Trigger[] | undefined; rest?: number; danger?: boolean; layer?: Layer };
/** A press lasts `len` s, then `rest` s in the band before the next. Alone is no friend within `alone`; a launch is
 *  pressed for `fresh` s after it, by a wing within `reach` of it. */
export const PRESS = { len: 6, rest: 4, alone: 400, fresh: 4, reach: 3000 };

export interface Ship {
  id: number; side: Side; kind: ShipKind; name: string;
  x: number; z: number; a: number; v: number;
  hull: number; hullMax: number; shield: number; shieldMax: number;
  /** When it last took a hit, and the bearings of recent hits (for split shields). */
  lastHit: number; hits: { b: number; t: number }[]; splitUntil: number;
  order: ShipOrder; gunCd: number; dead: boolean;
  /** Run by a captain AI rather than by the player's hand, with this doctrine. */
  auto: boolean; doctrine: Doctrine;
  /** A captain's focus: the ship its wings and guns go for. */
  focus: number;
  /** The ship giving it orders (the fractal: a dreadnought's destroyers point here). */
  boss: number;
  /** Dazed (pulled out of hyperspace short): no guns until then. */
  stunUntil: number;
  /** Spare craft in the hangar: a wing wiped out is rebuilt from them and relaunched. */
  reserve: number;
  /** Wings this hull is building (a carrier, a station or the flagship), the first one under way. See `queueWing`. */
  queue: Build[];
  /** Firing gives a ship away: until then any enemy sensor in range sees it, rift or no rift. */
  loudUntil: number;
  /** Where an ambusher waits (the theater): it goes back there when nothing it can see is close. */
  post: { x: number; z: number } | null;
  /** The most it makes way, if less than its hull can: a laden hauler, a sensor ship towing its array. */
  most?: number;
  /** Its guns reach this many times its hull's `range`: a Chase refit buys tiers of it (`REACH`). Unset is 1. */
  reach?: number;
  /** A tender's supply still aboard, and whether it lies docked beside its hull (`boss`) now. See `stepTenders`. */
  load?: number; docked?: boolean;
  /** Among the mines of a belt: the way made since the last one it struck, and whether it has struck any. */
  mined?: number; struck?: boolean;
  /** Mines it has struck, and sappers' charges that have gone off on it: each new one is a moment for the camera. */
  strikes?: number; charged?: number; torped?: number;
  /** A Lumidian capital ship's drive and engines, the stages under its shields; null on every other hull. */
  core: Core | null;
}

/** Under the shields of a Lumidian capital ship: the hyperdrive at the stern, then the engines, each with its own hit
 *  points. See `inside`, `stepCore` and `cornered`. */
export interface Core {
  drive: number; driveMax: number; engine: number; engineMax: number;
  /** Seconds the jump drive takes to spool (0: this ship isn't going anywhere) and how far along it is. */
  spool: number; spooled: number;
  /** It has jumped out of the battle, damage and all. */
  jumped: boolean;
  /** A carrier whose engines are going: when they die and it goes cornered cat (0: not failing). */
  diesAt: number;
  /** The flights a carrier keeps below for that moment. */
  surge: Role[];
}

export interface Craft { id: number; x: number; z: number; vx: number; vz: number; hp: number; dead: boolean; torps: number; cd: number; foe: number }

export interface Wing {
  id: number; side: Side; role: Role; name: string; home: number;
  craft: Craft[]; formation: Formation; order: WingOrder; approach: Approach;
  /** The wing's anchor: the point its craft keep formation round. */
  x: number; z: number;
  state: "docked" | "launching" | "out" | "returning";
  launchAt: number;
  /** A play holds a wing at its waypoint until its group is all there (a pincer arrives at once). */
  group: number; groupAt: number; staged: boolean; waypoint: { x: number; z: number } | null;
  /** A route drawn on the table: points to pass, in order, before the waypoint and the order. */
  route: { x: number; z: number }[];
  /** An order the play put off until a time (a feint's real strike). */
  later: { at: number; order: WingOrder; approach: Approach; push: Push } | null;
  /** How hard it goes at its order (`PUSH`); when it first came into contact on it (0: not yet), and how many craft
   *  it had then, which its losses count against (both start again when it is sent at something else, `pressOn`: what it presses, 0 none). When it last broke off.
   *  `breaks`: its order said how hard, so it breaks off by it; a play's own call (no how-hard given) holds on as it always did. */
  push: Push; breaks: boolean; pressOn: number; pressFrom: number; pressSize: number; brokeAt: number;
  size: number;
  /** When its leader last spoke, so the comms don't stutter. */
  saidAt: number;
  /** When its last craft died. */
  wipedAt: number;
  /** A cornered carrier's rammers: they fly into the ship they attack. */
  dive: boolean;
  /** The layer it is told to fly in, and its height now (it climbs or dives one layer in `LAYER.shift` s). */
  layer: Layer; alt: number;
}

/** `alt`: the height it was loosed at (a bomber's), which it keeps. */
export interface Torp { id: number; side: Side; x: number; z: number; vx: number; vz: number; target: number; ttl: number; dead: boolean; alt: number }

export interface Planet { name: string; x: number; z: number; r: number; base: number; baseMax: number }

/** What dealt a hit on a ship, for the after-action report. */
export type DmgSrc = "guns" | "torps" | "craft" | "rake" | "mines" | "charges";
export type FxKind = "gun" | "pdc" | "bolt" | "boom" | "bigboom" | "rake" | "jump" | "torphit";
/** `y`: the height (in layers) it happens at, for craft. */
export interface Fx { n: number; k: FxKind; side: Side; x1: number; z1: number; x2: number; z2: number; y: number }

/** A gravity well: a star, a planet, a rift or a black hole. Inside `r` hulls and craft fall along it (faster, bent toward
 *  it); nothing enters `core`, and nothing that enters a black hole's comes out (anomalies.ts). */
export interface Well { kind: "star" | "planet" | "rift" | "hole"; name: string; x: number; z: number; core: number; r: number; pull: number }
/** Where sensors fail: a rift (depth 1: scouts and the sensor ship see in) or the thermal shear round a star (depth
 *  2: only the sensor ship, or thermal sensors), or in a battle a nebula or a field of wrecks (depth 1). Point blank,
 *  anything is seen. */
export interface Veil { kind: "rift" | "shear" | "nebula" | "wreck"; x: number; z: number; r: number; depth: number }
export interface Mine { id: number; side: Side; x: number; z: number; dead: boolean }
/** A strongpoint: hold it (hulls inside, none of theirs) and it pays supply. `hold` runs -1 (the Liberation) to 1 (yours). */
export interface Strongpoint { id: number; name: string; x: number; z: number; r: number; owner: Side | null; hold: number }

/** The theater: a whole star system in the fog. Null in the older battles, where everyone sees everything. */
export interface Field {
  /** Half the map's size: it runs -wide..wide in x and -deep..deep in z. */
  wide: number; deep: number;
  wells: Well[]; veils: Veil[]; mines: Mine[]; points: Strongpoint[];
  /** The enemy ships, wings and mines each side sees now (the sensors refresh it twice a second). */
  sees: Record<Side, Set<number>>;
  /** Thermal sensors bought: +1 to every sensor of that side. */
  tier: Record<Side, number>;
  /** The sensor ship's active ping: everything within its reach shows until `until`; the next one after `ready`. */
  ping: { x: number; z: number; until: number; ready: number };
  /** Where each side last saw each enemy hull, kept after its sensors lose it (until it is seen again or dies). */
  known: Record<Side, Map<number, { x: number; z: number; t: number }>>;
  /** Since when you have held every strongpoint (0: you don't). */
  heldSince: number;
}

export interface Wave { at: number; done: boolean; ships: { kind: ShipKind; wings: Role[] }[] }

export interface World {
  t: number; rng: number; nextId: number;
  mode: "flagship" | "armada";
  ships: Ship[]; wings: Wing[]; torps: Torp[];
  planet: Planet; lane: { x: number; z: number };
  waves: Wave[];
  fx: Fx[]; fxN: number;
  /** Lines for the comms log: who said it and what. */
  comms: { t: number; side: Side; who: string; say: string }[];
  outcome: null | "win" | "loss" | "draw";
  why: string;
  focus: number; foresightUntil: number; tranceUntil: number; voiceUntil: number;
  /** Orders on the radio, not yet heard by the wings (they land `COMMS_LAG` s after you give them). */
  pending: Pending[];
  /** The Liberation admiral: its temper (what it does when you rake) and the doctrine it runs now. */
  rimTemper: "zealot" | "pragmatist" | "cagey"; rimDoctrine: Doctrine; rimIntent: string; rimNext: number;
  flagship: number;
  limit: number;
  stats: { navyCraftLost: number; rimCraftLost: number; torpsShot: number; torpsHit: number; splits: number; shipsLost: Record<Side, number>; dealt: Record<Side, Record<DmgSrc, number>> };
  groupN: number;
  field: Field | null;
  /** Lane exits, mine belts and blind spots (`ground.ts`): the quick battle and the Armada. Null elsewhere. */
  ground: Ground | null;
  /** A level's own rule (`src/sim/levels.ts`); null in the other battles. */
  goal: Goal | null;
  /** Boarding: the shuttles still in your destroyer's hangar, those on their way or docked, the capture clock running
   *  (null: none), and the Liberation hulls you have taken. See `board`. */
  shuttles: number; boarders: Shuttle[]; capture: { target: number; from: number } | null; taken: number[];
  /** Liberation sappers out now, and whether this battle has had its team (sappers.ts). */
  sappers: Sapper[]; sapped: boolean;
  /** The other side's minds (and your plain commanders) fly the three layers too. Off by default and in the
   *  lessons, where every wing stays level unless you move it. */
  layers: boolean;
  /** How big the map is (`MAP`): 1 everywhere in the theater and in a bare world, `BIG` in the battles. */
  scale: Scale;
  /** The hunt (#6824), the loop of the big map's battles: decks hold their wings until launched, and a wave crossing
   *  open space is under fire all the way (`EXPOSE`). Off in the theater and the lessons. */
  hunt: boolean;
  /** Each side's supply: held strongpoints (and tenders) pay it, the yards spend it (`queueWing`). Zero in the lessons. */
  supply: Record<Side, number>;
  /** When each side's called tender comes out of the lane (0: none on the way). See `callTender`. */
  tender: Record<Side, number>;
}

/** A boarding shuttle full of marines: slow, thin-skinned, and docked once it reaches its ship. */
export interface Shuttle { id: number; x: number; z: number; hp: number; target: number; docked: boolean; dead: boolean; chasedBy: number[] }

/** A level's rule: what the clock running out means (a strike you were too slow for is lost, a last stand you outlast
 *  is won), and a ship of yours that must reach a point alive. A ship that jumps away (`spool`) loses it too. */
export interface Goal {
  onTime: "win" | "loss"; why: string;
  /** What the report says when every Lumidian hull is gone, in place of the base being yours. */
  cleared?: string;
  escort?: { ship: number; x: number; z: number; r: number; why: string };
}

/** A hull's numbers: size, speed, guns, point defence and what its hangar launches. */
export const HULL: Record<ShipKind, { r: number; hull: number; shield: number; speed: number; turn: number; guns: number; range: number; pd: number; pdRange: number }> = {
  dreadnought: { r: 230, hull: 16000, shield: 8000, speed: 9, turn: 0.05, guns: 220, range: 1100, pd: 14, pdRange: 220 },
  destroyer: { r: 90, hull: 6000, shield: 2600, speed: 16, turn: 0.12, guns: 90, range: 900, pd: 7, pdRange: 170 },
  frigate: { r: 40, hull: 1700, shield: 1000, speed: 30, turn: 0.4, guns: 16, range: 600, pd: 5, pdRange: 150 },
  sensor: { r: 45, hull: 1400, shield: 900, speed: 26, turn: 0.35, guns: 6, range: 500, pd: 6, pdRange: 160 },
  corvette: { r: 28, hull: 500, shield: 260, speed: 40, turn: 0.6, guns: 9, range: 500, pd: 4, pdRange: 130 },
  cruiser: { r: 75, hull: 2200, shield: 1300, speed: 14, turn: 0.15, guns: 30, range: 850, pd: 6, pdRange: 160 },
  carrier: { r: 80, hull: 1900, shield: 900, speed: 12, turn: 0.12, guns: 10, range: 600, pd: 7, pdRange: 170 },
  station: { r: 85, hull: 3000, shield: 2200, speed: 0, turn: 0, guns: 30, range: 900, pd: 9, pdRange: 190 },
  /** The Liberation's answer to the firepower it lacks: a round hull with deep shields and a thick point-defence screen. */
  bulwark: { r: 95, hull: 3600, shield: 5200, speed: 11, turn: 0.1, guns: 34, range: 800, pd: 12, pdRange: 210 },
  minelayer: { r: 50, hull: 1300, shield: 900, speed: 18, turn: 0.3, guns: 6, range: 450, pd: 5, pdRange: 140 },
  /** The supply line (#7706): slow and soft, no guns at all, a heavy point-defence screen round its cargo. */
  tender: { r: 60, hull: 1100, shield: 500, speed: 8, turn: 0.1, guns: 0, range: 0, pd: 13, pdRange: 210 },
};

/** A craft's numbers by role: speed, hit points, gun damage a second, and what it is good against. */
export const CRAFT: Record<Role, { speed: number; hp: number; dps: number; vs: Record<Role, number>; vsShip: number; torps: number }> = {
  interceptor: { speed: 150, hp: 22, dps: 9, vs: { interceptor: 1, bomber: 1.6, escort: 0.6, scout: 1.8 }, vsShip: 1.5, torps: 0 },
  bomber: { speed: 85, hp: 34, dps: 4, vs: { interceptor: 0.5, bomber: 0.6, escort: 0.4, scout: 0.5 }, vsShip: 1, torps: 2 },
  escort: { speed: 115, hp: 44, dps: 8, vs: { interceptor: 1.4, bomber: 1, escort: 1, scout: 1.4 }, vsShip: 2, torps: 0 },
  /** Unarmed and fast: eyes, not guns. */
  scout: { speed: 240, hp: 16, dps: 0, vs: { interceptor: 0, bomber: 0, escort: 0, scout: 0 }, vsShip: 0, torps: 0 },
};

export const TORP = { speed: 190, dmg: 240, ttl: 9, bypass: 0.3, launch: 340 };

/** How big a battle's map is, against the numbers above (#6823). `spread`: the capital ships' battle, that many times
 *  bigger: every scripted position is that far out (the builders multiply their chart by it), and ships move and
 *  shoot that much further, so a ship's fight keeps its timing while its hull stays the size it was (ships look
 *  small). `craft`: craft, torpedoes and shuttles fly that many times faster, and what a craft does at its own scale
 *  (point defence, a torpedo's launch range, a line's reach, a flank's waypoint) reaches as far. So a wing's trip
 *  takes `spread / craft` times as long as it did: a strike is a long trip you commit to. `lines`: wings fight in lines
 *  (`LINE`), not a dogfight. The theater is a star system already, so it keeps 1, and its dogfights for now. */
export interface Scale { spread: number; craft: number; lines: boolean }
export const SMALL: Scale = { spread: 1, craft: 1, lines: false };
export const BIG: Scale = { spread: 8, craft: 3, lines: true };
/** The Chase's map: the big one, with its own balance pass (scripts/balance.ts, #6889). Everything in src/chase reads
 *  its size from here. */
export const CHASE_MAP: Scale = BIG;
/** A ship's speed and gun range on this map. */
export const hullSpeed = (w: World, s: Ship) => Math.min(HULL[s.kind].speed * w.scale.spread, s.most ?? Infinity);
/** Reach tiers, the Chase's refit path (#7704): each tier adds `step` of a hull's gun range, up to `top` tiers. */
export const REACH = { step: 0.12, top: 3 };
/** A hull's gun range multiplier at reach tier `tier` (0: none bought). */
export const reachAt = (tier: number) => 1 + REACH.step * Math.max(0, Math.min(REACH.top, tier));
/** A ship's gun range on this map, its reach tier (`Ship.reach`) and all. */
export const gunRange = (w: World, s: Pick<Ship, "kind" | "reach">) => HULL[s.kind].range * (s.reach ?? 1) * w.scale.spread;
export const pdRange = (w: World, k: ShipKind) => HULL[k].pdRange * w.scale.craft;
export const craftSpeed = (w: World, r: Role) => CRAFT[r].speed * w.scale.craft;
/** Wings fight in lines (#6823): two wings that meet stand off `stand` apart, each craft holding its slot, and every
 *  craft fires on the nearest foe within `gun`, its hits falling off to half at the edge of that reach. `space` is
 *  the gap between craft in a line abreast. */
export const LINE = { stand: 120, gun: 140, space: 55 };
export const DT = 0.1;
const GATHER = 45;
/** A capital ship's takedown: the drive and engines as shares of its hull. A carrier's engines take `warn` seconds to
 *  die once shot through (its hull no lower than `holds` of full until then), and then it goes cornered cat: every flight off the deck, a wiped one back after `rebuild`
 *  seconds, the first flight ramming for `dive` damage a craft. */
export const TAKEDOWN = { drive: 0.2, engine: 0.25, warn: 6, holds: 0.15, flight: 5, rebuild: 6, dive: 110 };
/** Zone defense. Its anchor sits `out` from the flagship. A wing's reach is its gun range (`gun`) plus what its speed
 *  covers in `react` seconds (`PUSH`: a wing going harder reacts sooner), `stretch` times that along the threat axis. Its field is
 *  1 at the anchor and falls off like a cloud: under `floor` the wing picks nothing up, and above it the chance of a
 *  pick-up each second is `rate` times the field squared (twice that for the prey it is built for). */
export const ZONE = { out: 520, gun: 70, stretch: 1.6, floor: 0.15, rate: 2 };
export const FOCUS = { foresight: 40, trance: 60, voice: 25, foresightS: 25, tranceS: 15, voiceS: 40 };
/** Seconds an order to the wings spends on the radio before they act on it; Command Voice makes it none. */
export const COMMS_LAG = 1;
export type Power = "foresight" | "trance" | "voice";

const TAU = Math.PI * 2;
const wrap = (a: number) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
export const rand = (w: World) => nextRandom(w, "rng");
const dist = (ax: number, az: number, bx: number, bz: number) => len(bx - ax, bz - az);

/** How a well moves what flies in it, by heading, `k` deep (0 at the edge, 1 at the centre): round it (an orbit) is
 *  fast, falling in a little faster, and climbing straight out slow. So the slingshot (a route drawn round the rim)
 *  beats the straight line through, which falls in fast and pays it all back climbing out. */
export const WELL = { round: 2, deep: 2, fall: 0.3, climb: 0.25, scrape: 0.8, orbit: 0.8 };

/** The gravity wells of a battle: the Theater's, or its ground's. */
export const wellsIn = (w: World): Well[] => w.field?.wells ?? w.ground?.wells ?? [];

/** What the gravity wells do at a point for something heading `hx, hz`: `boost` multiplies speed and `ax, az` is the
 *  pull toward the well's core, which bends a moving hull's path. With no heading, the plain fall (up to 1.8x). */
export function wellAt(w: World, x: number, z: number, hx = 0, hz = 0) {
  let boost = 1, ax = 0, az = 0;
  const hl = dm.hypot(hx, hz);
  let pull = 1;
  for (const g of wellsIn(w)) {
    const dx = g.x - x, dz = g.z - z, d = dm.hypot(dx, dz);
    if (d >= g.r || d < 1) continue;
    const k = 1 - d / g.r;
    if (hl < 1e-6) boost = Math.max(boost, 1 + 0.8 * k);
    else {
      // Round it pays most low down, near the rim (`low` is 1 there): the slingshot is a low pass.
      const fall = (hx * dx + hz * dz) / (hl * d), round = 1 - fall * fall, low = clamp((g.r - d) / Math.max(1, g.r - g.core), 0, 1);
      boost *= 1 + WELL.round * dm.pow(low, WELL.deep) * round + k * (WELL.fall * Math.max(0, fall) - WELL.climb * Math.max(0, -fall));
      // Going round is an orbit: the speed carries it out as hard as the well pulls it in.
      pull = 1 - WELL.orbit * round;
    }
    ax += (dx / d) * g.pull * pull * k * k; az += (dz / d) * g.pull * pull * k * k;
  }
  return { boost: clamp(boost, 0.5, 2.4), ax, az };
}

/** Nothing flies into a star or a planet: a thing inside a core is put back on its rim. Says whether it was. */
function outOfCores(w: World, o: { x: number; z: number }, pad: number) {
  let hit = false;
  for (const g of w.field?.wells ?? []) {
    if (g.kind === "rift") continue;
    const d = dist(g.x, g.z, o.x, o.z), r = g.core + pad;
    if (d < r && d > 0.01) { o.x = g.x + ((o.x - g.x) / d) * r; o.z = g.z + ((o.z - g.z) / d) * r; hit = true; }
  }
  return hit;
}

/** Whether `side` can see the enemy ship, wing or mine `id`. Outside the theater everyone sees everything but the hulls
 *  in a blind spot. */
export const sees = (w: World, side: Side, id: number) => (w.field ? w.field.sees[side].has(id) : !w.ground?.hidden[side].has(id));

export function emptyWorld(seed: number, mode: World["mode"] = "flagship"): World {
  return {
    t: 0, rng: seed >>> 0, nextId: 1, mode, ships: [], wings: [], torps: [],
    planet: { name: "Byrne", x: 0, z: 0, r: 420, base: 2600, baseMax: 2600 }, lane: { x: 0, z: 0 },
    waves: [], fx: [], fxN: 0, comms: [], outcome: null, why: "",
    focus: 30, foresightUntil: 0, tranceUntil: 0, voiceUntil: 0, pending: [],
    rimTemper: "zealot", rimDoctrine: "steady", rimIntent: "", rimNext: 0,
    flagship: 0, limit: 480,
    stats: { navyCraftLost: 0, rimCraftLost: 0, torpsShot: 0, torpsHit: 0, splits: 0, shipsLost: { navy: 0, rim: 0 }, dealt: { navy: { guns: 0, torps: 0, craft: 0, rake: 0, mines: 0, charges: 0 }, rim: { guns: 0, torps: 0, craft: 0, rake: 0, mines: 0, charges: 0 } } },
    groupN: 0, field: null, ground: null, goal: null, shuttles: BOARD.shuttles, boarders: [], sappers: [], sapped: false, capture: null, taken: [], layers: false, scale: SMALL, hunt: false, supply: { navy: 0, rim: 0 }, tender: { navy: 0, rim: 0 },
  };
}

export function addShip(w: World, side: Side, kind: ShipKind, name: string, x: number, z: number, a: number, auto: boolean): Ship {
  const h = HULL[kind];
  const s: Ship = {
    id: w.nextId++, side, kind, name, x, z, a, v: 0, hull: h.hull, hullMax: h.hull, shield: h.shield, shieldMax: h.shield,
    lastHit: -99, hits: [], splitUntil: 0, order: { k: "hold" }, gunCd: rand(w) * 2, dead: false, auto, doctrine: "steady", focus: 0, boss: 0, stunUntil: 0, reserve: 0, queue: [], loudUntil: 0, post: null,
    core: side === "rim" && (kind === "carrier" || kind === "cruiser" || kind === "bulwark")
      ? { drive: h.hull * TAKEDOWN.drive, driveMax: h.hull * TAKEDOWN.drive, engine: h.hull * TAKEDOWN.engine, engineMax: h.hull * TAKEDOWN.engine, spool: 0, spooled: 0, jumped: false, diesAt: 0, surge: kind === "carrier" ? ["interceptor", "bomber", "interceptor"] : [] }
      : null,
  };
  w.ships.push(s);
  return s;
}

/** Start the jump drive: `seconds` from now the ship is gone, unless the drive dies first. */
export function spool(s: Ship, seconds: number) { if (s.core) s.core.spool = seconds; }
/** The ship now spooling to jump (or whose spool a dead drive stopped), for the bar on the HUD. */
export const spooling = (w: World) => w.ships.find((s) => !s.dead && s.core?.spool);
/** Dead in the water: engines gone, so it can't move. It can be broken, and this is where boarding shuttles will hook
 *  in once there are any: a boardable ship is one they can take. */
export const boardable = (s: Ship) => !s.dead && !!s.core && s.core.engine <= 0 && !s.core.diesAt;
/** Boarding a ship dead in the water: a destroyer flagship's `shuttles` fly at `speed` with `hp` each, and take fire
 *  from Lumidian craft within `gun` (fighter wings within `spot` turn onto them) and point defence. Docked (within `dock` of its hull), the capture runs `clock`
 *  seconds; any Lumidian craft flying within `guard` of her breaks it, and so does any flight of her own still up (a
 *  carrier boarded mid-surge is a trap). A ship taken flies your colours. */
export const BOARD = { shuttles: 2, speed: 80, hp: 90, gun: 90, spot: 600, dock: 30, clock: 12, guard: 700 };

/** Send the shuttles in the hangar at a boardable ship. Answers why not, or "". */
export function board(w: World, target: number): string {
  const fl = flagship(w), s = ship(w, target);
  if (!fl || fl.kind !== "destroyer") return "Only a destroyer carries boarding shuttles.";
  if (!s || s.side === fl.side || !boardable(s)) return "Board: mark a Lumidian ship dead in the water.";
  if (w.boarders.some((b) => !b.dead) || w.capture) return "The shuttles are already out.";
  if (!w.shuttles) return "No shuttles left.";
  for (let i = 0; i < w.shuttles; i++) w.boarders.push({ id: w.nextId++, x: fl.x + (i - 0.5) * 40, z: fl.z + (i - 0.5) * 40, hp: BOARD.hp, target, docked: false, dead: false, chasedBy: [] });
  w.shuttles = 0;
  say(w, "navy", "Marines", ownFlights(w, s) ? `Shuttles away for the ${s.name}. Her flights are still up, sir: they'll come back for her.` : `Shuttles away for the ${s.name}.`);
  return "";
}

/** A ship's own flights still in the air. */
const ownFlights = (w: World, s: Ship) => w.wings.some((g) => g.home === s.id && g.state === "out" && alive(g).length > 0);

/** The wings that chased a shuttle gone or docked go back to their ship. */
function unchase(w: World, b: Shuttle) {
  for (const id of b.chasedBy) { const g = wing(w, id); if (g?.order.k === "patrol") g.order = { k: "escort", target: g.home, targetIs: "ship" }; }
  b.chasedBy = [];
}

/** The shuttles' flight, the fire they take, and the capture clock. */
function stepBoarding(w: World, dt: number) {
  for (const b of w.boarders) {
    if (b.dead || b.docked) continue;
    const s = ship(w, b.target);
    // Their ship gone (sunk or jumped): the marines turn for home.
    if (!s || !boardable(s)) { b.dead = true; w.shuttles++; unchase(w, b); continue; }
    const d = dist(b.x, b.z, s.x, s.z), k = Math.min(1, (BOARD.speed * w.scale.craft * dt) / Math.max(1, d));
    b.x += (s.x - b.x) * k; b.z += (s.z - b.z) * k;
    for (const g of w.wings) {
      if (g.side !== "rim" || g.state !== "out" || g.role === "scout" || g.role === "bomber" || g.dive || !alive(g).length) continue;
      // A fighter wing that sees a shuttle near it goes after it.
      if (g.order.k === "patrol" && b.chasedBy.includes(g.id) || dist(g.x, g.z, b.x, b.z) < BOARD.spot) {
        g.order = { k: "patrol", x: b.x, z: b.z };
        if (!b.chasedBy.includes(g.id)) b.chasedBy.push(g.id);
      }
      for (const c of alive(g)) if (dist(c.x, c.z, b.x, b.z) < BOARD.gun) b.hp -= CRAFT[g.role].dps * dt;
    }
    // Point defence, at its usual rate of hits.
    for (const o of w.ships) if (!o.dead && o.side === "rim" && dist(o.x, o.z, b.x, b.z) < pdRange(w, o.kind) + HULL[o.kind].r) b.hp -= HULL[o.kind].pd * 0.16 * 14 * dt;
    if (b.hp <= 0) { b.dead = true; unchase(w, b); fx(w, "boom", "navy", b.x, b.z); say(w, "navy", "Marines", "Shuttle down!"); continue; }
    if (dist(b.x, b.z, s.x, s.z) < HULL[s.kind].r + BOARD.dock) {
      b.docked = true; unchase(w, b);
      if (!w.capture) { w.capture = { target: s.id, from: w.t }; say(w, "navy", "Marines", `Aboard the ${s.name}. Keep their fighters off us.`); }
    }
  }
  const cap = w.capture, s = cap && w.ships.find((o) => o.id === cap.target);
  if (!cap || !s) return;
  const lose = (why: string) => { w.capture = null; for (const b of w.boarders) if (b.docked) b.dead = true; say(w, "navy", "Marines", why); };
  if (s.dead || !boardable(s)) return lose(`We've lost the ${s.name}.`);
  const near = w.wings.some((g) => g.side === "rim" && g.state === "out" && alive(g).some((c) => dist(c.x, c.z, s.x, s.z) < BOARD.guard));
  if (near || ownFlights(w, s)) return lose(`They've retaken the ${s.name}. The boarders are gone.`);
  if (w.t - cap.from < BOARD.clock) return;
  w.capture = null;
  for (const b of w.boarders) if (b.docked) b.dead = true;
  take(w, s);
}

/** A boarded ship strikes her colours: yours now, engines dead, her hangar empty. */
function take(w: World, s: Ship) {
  w.taken.push(s.id);
  w.stats.shipsLost.rim++;
  s.side = "navy"; s.core = null; s.auto = false; s.reserve = 0; s.queue = []; s.focus = 0; s.post = null;
  s.order = { k: "hold" };
  for (const g of w.wings) if (g.home === s.id) { g.state = "docked"; g.craft = []; }
  say(w, "navy", "Marines", `The ${s.name} is ours.`);
}

/** The capture clock running now, for the bar on the HUD: whose, and how far along (0 to 1). */
export const capturing = (w: World) => {
  const s = w.capture && ship(w, w.capture.target);
  return s ? { ship: s, done: (w.t - w.capture!.from) / BOARD.clock, left: BOARD.clock - (w.t - w.capture!.from) } : null;
};

/** Craft a side fields by role: every flight in the air or below, a carrier's surge flights among them. */
export function mix(w: World, side: Side) {
  const n: Record<Role, number> = { interceptor: 0, bomber: 0, escort: 0, scout: 0 };
  for (const g of w.wings) if (g.side === side) n[g.role] += g.size;
  for (const s of w.ships) if (s.side === side && !s.dead && s.core && !boardable(s)) for (const r of s.core.surge) n[r] += TAKEDOWN.flight;
  return n;
}

/** A wing in `home`'s hangar, launched at `at` seconds (docked until then). */
export function addWing(w: World, home: Ship, role: Role, name: string, size: number, at = 0): Wing {
  const g: Wing = {
    id: w.nextId++, side: home.side, role, name, home: home.id, craft: [], push: "steady", breaks: false, pressOn: 0, pressFrom: 0, pressSize: size, brokeAt: -99, formation: role === "bomber" ? "tight" : "screen",
    order: { k: "escort", target: home.id, targetIs: "ship" }, approach: "direct", x: home.x, z: home.z,
    state: "launching", launchAt: at, group: 0, groupAt: 0, staged: true, waypoint: null, later: null, route: [], size, saidAt: -99, wipedAt: 0, dive: false, layer: 0, alt: 0,
  };
  w.wings.push(g);
  return g;
}

// ---------------------------------------------------------------- the hunt (#6824)

/** A wing's `launchAt` while its deck holds it: it waits there until a launch (`launchWings`, or any play or route
 *  sent to it) gives it a time. */
export const ON_DECK = Infinity;
export const onDeck = (g: Wing) => g.state === "launching" && g.launchAt === ON_DECK;
/** Launch the wings among `ws` still on deck, `gap` s apart. Answers how many went. */
export function launchWings(w: World, ws: Wing[], gap = 1.5) {
  let n = 0;
  for (const g of ws) if (onDeck(g) && (alive(g).length || !g.craft.length)) g.launchAt = w.t + n++ * gap;
  return n;
}
/** When a wing home from a sortie (or rebuilt from spares) goes out again: in the hunt it waits on deck. */
const relaunch = (w: World, at: number) => (w.hunt ? ON_DECK : at);

// ---------------------------------------------------------------- the yards (#7705)

/** A wing a yard is building: its role and the seconds left. */
export interface Build { role: Role; left: number }
/** What a wing costs in supply, and how long its yard takes over it. */
export const YARD: Record<Role, { cost: number; time: number }> = {
  interceptor: { cost: 4, time: 25 }, bomber: { cost: 6, time: 35 }, escort: { cost: 5, time: 30 }, scout: { cost: 3, time: 20 },
};
/** The stock each side starts a quick battle, the Armada or a Chase battle with (a lesson starts with none). */
export const START_SUPPLY = 12;
/** The most wings one yard holds in its queue. */
export const QUEUE_MAX = 5;
/** Craft in a freshly built wing. */
export const WING_SIZE: Record<Role, number> = { interceptor: 5, bomber: 4, escort: 5, scout: 3 };
/** Which hulls have a yard: carriers, a station and your flagship. */
export const builds = (w: World, s: Ship) => !s.dead && (s.kind === "carrier" || s.kind === "station" || s.id === w.flagship);
/** What a yard builds here: Darts, Mauls and Wardens everywhere, and Scobs (scouts) where there is a fog or a mine belt to scout. */
export const yardRoles = (w: World): Role[] => (w.field || w.ground?.belts.length || w.ground?.anomalies.length ? ["interceptor", "bomber", "escort", "scout"] : ["interceptor", "bomber", "escort"]);

/** Supply in (a held strongpoint, a tender) or out: never below zero. The one door for both. */
export function addSupply(w: World, side: Side, n: number) {
  w.supply[side] = Math.max(0, w.supply[side] + n);
}

/** Queue a wing on `s`'s yard, paid now. Answers why not, or "". */
export function queueWing(w: World, s: Ship, role: Role): string {
  if (!builds(w, s)) return `The ${s.name} has no yard.`;
  if (!yardRoles(w).includes(role)) return "Nothing to scout here.";
  if (s.queue.length >= QUEUE_MAX) return `The ${s.name}'s yard is full.`;
  const { cost, time } = YARD[role];
  if (w.supply[s.side] < cost) return `Needs ${cost} supply; you have ${Math.floor(w.supply[s.side])}.`;
  addSupply(w, s.side, -cost);
  s.queue.push({ role, left: time });
  return "";
}

/** Take the `i`th wing (the last, by default) off `s`'s queue, its supply back. Answers why not, or "". */
export function cancelWing(w: World, s: Ship, i = s.queue.length - 1): string {
  const b = s.queue[i];
  if (!b) return "Nothing queued.";
  s.queue.splice(i, 1);
  addSupply(w, s.side, YARD[b.role].cost);
  return "";
}

/** Each yard works on the head of its queue (not while dazed); a finished wing waits on deck, in the hunt, until launched. */
function yards(w: World, dt: number) {
  for (const s of w.ships) {
    const b = s.queue[0];
    if (!b || s.dead || w.t < s.stunUntil) continue;
    b.left -= dt;
    if (b.left > 0) continue;
    s.queue.shift();
    const g = addWing(w, s, b.role, nextCall(w, s.side), WING_SIZE[b.role], relaunch(w, w.t + 2));
    if (b.role === "scout") g.formation = "loose";
    if (s.side === "navy") say(w, "navy", "Deck", `${g.name} wing is built and on the deck of the ${s.name}.`);
  }
}

// ---------------------------------------------------------------- the supply line (#7706)

/** A tender: called in, it comes out of the lane `lead` s later with `load` supply aboard. Docked beside a hull
 *  (within `dock` of its side, times the map's spread, the hull making less than `slow` of its way) it pays the load
 *  out at `pay` a second, patches the hull's shields at `patch` of them a second, fills the racks of that hull's
 *  bombers within `reach` (times the spread), and a wing coming home to it is back up in `rearm` s, not the usual 6. */
export const TENDER = { lead: 30, load: 10, dock: 300, slow: 0.4, pay: 1, patch: 0.02, reach: 500, rearm: 1 };

/** Call a tender to `side`. It costs nothing, but only one is on the way at a time. Answers why not, or "". */
export function callTender(w: World, side: Side): string {
  if (w.tender[side]) return `A tender is already on its way: ${Math.ceil(w.tender[side] - w.t)} s out.`;
  if (!w.ships.some((s) => !s.dead && s.side === side && s.kind !== "tender")) return "No hull left to tend.";
  w.tender[side] = w.t + TENDER.lead;
  if (side === "navy") say(w, "navy", "Logistics", `Tender called. Out of the lane in ${TENDER.lead} s.`);
  return "";
}

/** The ship a docked tender of `side` is tending at `s` (the one it lies beside), if any. */
export const tendedBy = (w: World, s: Ship) => w.ships.find((t) => !t.dead && t.kind === "tender" && t.docked && t.boss === s.id);

/** A called tender out of the lane: in the theater, or for the Liberation, at the lane's mouth; elsewhere the navy's
 *  drops in astern of the flagship, like the Liberation's reinforcements. */
function tenderIn(w: World, side: Side) {
  w.tender[side] = 0;
  const fl = side === "navy" ? flagship(w) : null, k = w.scale.spread;
  const at = !fl || w.field ? w.lane : { x: fl.x - dm.cos(fl.a) * 900 * k, z: fl.z - dm.sin(fl.a) * 900 * k };
  const n = w.ships.filter((s) => s.kind === "tender" && s.side === side).length;
  const name = side === "navy" ? TENDER_NAMES[n % TENDER_NAMES.length] : rimShipName(w);
  const s = addShip(w, side, "tender", name, at.x, at.z, fl ? fl.a : 0, true);
  s.load = TENDER.load;
  fx(w, "jump", side, s.x, s.z, s.x - dm.cos(s.a) * 600, s.z - dm.sin(s.a) * 600);
  const to = tenderHull(w, s);
  if (side === "navy") say(w, "navy", "Logistics", `The tender ${s.name} is out of the lane${to ? `, making for the ${to.name}` : ""}. Keep her covered.`);
  else say(w, "navy", "Sensors", `A Liberation tender out of the lane${to ? `, making for the ${to.name}` : ""}. Kill it before it docks.`);
}

/** The hull a tender serves: the one it was making for while that lives, else its side's nearest yard, else the nearest hull. */
function tenderHull(w: World, s: Ship): Ship | undefined {
  const had = ship(w, s.boss);
  if (had && had.kind !== "tender") return had;
  const mine = w.ships.filter((o) => !o.dead && o.side === s.side && o.kind !== "tender");
  const near = (a: Ship, b: Ship) => dist(a.x, a.z, s.x, s.z) - dist(b.x, b.z, s.x, s.z);
  return mine.filter((o) => builds(w, o)).sort(near)[0] ?? mine.sort(near)[0];
}

/** The called tenders arrive, and each tender makes for its hull, docks beside it and serves it. A tender never
 *  fights: this sets its order every tick, over any captain's. */
function stepTenders(w: World, dt: number) {
  for (const side of ["navy", "rim"] as const) if (w.tender[side] && w.t >= w.tender[side]) tenderIn(w, side);
  const k = w.scale.spread;
  for (const s of w.ships) {
    if (s.dead || s.kind !== "tender") continue;
    const t = tenderHull(w, s);
    if (!t) { s.order = { k: "hold" }; s.docked = false; continue; }
    s.boss = t.id;
    const off = HULL[t.kind].r + HULL.tender.r + 80 * k, beam = t.a + Math.PI / 2;
    s.order = { k: "move", x: t.x + dm.cos(beam) * off, z: t.z + dm.sin(beam) * off };
    const gap = dist(s.x, s.z, t.x, t.z) - HULL[t.kind].r - HULL.tender.r;
    const docked = gap < TENDER.dock * k && t.v <= TENDER.slow * Math.max(1, hullSpeed(w, t));
    if (docked && !s.docked && s.side === "navy") say(w, "navy", "Logistics", `${s.name} docked beside the ${t.name}: ${Math.round(s.load ?? 0)} supply coming over.`);
    s.docked = docked;
    if (!docked) continue;
    const pay = Math.min(s.load ?? 0, TENDER.pay * dt);
    if (pay > 0) { s.load = (s.load ?? 0) - pay; addSupply(w, s.side, pay); if (s.load <= 1e-6 && s.side === "navy") say(w, "navy", "Logistics", `${s.name}'s load is all over. She stays to rearm.`); }
    t.shield = Math.min(t.shieldMax, t.shield + t.shieldMax * TENDER.patch * dt);
    for (const g of w.wings) {
      if (g.home !== t.id || g.role !== "bomber") continue;
      for (const c of alive(g)) if (dist(c.x, c.z, s.x, s.z) < TENDER.reach * k) c.torps = CRAFT.bomber.torps;
    }
  }
}

/** Open space: a wing further than `cover` from every hull of its own side, and not yet inside `close` of an enemy
 *  hull (where point defence takes over), is under their long fire while any enemy hull is within `reach`. Each craft
 *  takes a hit of `dmg` with a chance of `rate` a second, so what a wave loses grows with the open space it crosses:
 *  launch from far and it arrives weaker. A loose wing jinks out of some of it, a tight one draws more. Distances are
 *  in the small map's units, times the map's spread. A wing that broke off is under it too on its way home, for `tail`
 *  seconds and `back` times as hard: a wave that turns back shows its tail to their guns (#6892). */
export const EXPOSE = { cover: 250, close: 300, reach: 2600, rate: 0.03, dmg: 12, tail: 60, back: 2 };

function expose(w: World, g: Wing, dt: number) {
  const k = w.scale.spread, foe: Side = g.side === "navy" ? "rim" : "navy";
  const own = nearestShip(w, g.side, g.x, g.z), them = nearestShip(w, foe, g.x, g.z);
  if (!them || !sees(w, foe, g.id)) return;
  const d = dist(g.x, g.z, them.x, them.z);
  if (d < EXPOSE.close * k || d > EXPOSE.reach * k || (own && dist(g.x, g.z, own.x, own.z) < EXPOSE.cover * k)) return;
  const p = EXPOSE.rate * dt * (g.formation === "loose" ? 0.6 : g.formation === "tight" ? 1.2 : 1) * (g.state === "returning" ? EXPOSE.back : 1);
  for (const c of alive(g)) if (rand(w) < p) { hitCraft(w, g, c, EXPOSE.dmg); fx(w, "bolt", foe, them.x, them.z, c.x, c.z, g.alt); }
}

/** Which beat of the hunt the battle is in, for the HUD: `wave` their fighters out and crossing toward us, `hold`
 *  their wave on our line (within `HOLD` of one of our hulls), `counter` our strike out at their ships, `deck` both
 *  decks holding. Null outside the hunt. */
export type Phase = "deck" | "wave" | "hold" | "counter";
export const HOLD = 600;
export function phase(w: World): Phase | null {
  if (!w.hunt) return null;
  const out = (side: Side) => w.wings.filter((g) => g.side === side && g.state === "out" && alive(g).length > 0);
  const rim = out("rim").filter((g) => g.order.k === "attack" || g.order.k === "man" || g.dive);
  const onUs = (g: Wing) => w.ships.some((s) => !s.dead && s.side === "navy" && dist(g.x, g.z, s.x, s.z) < HOLD * w.scale.spread);
  if (rim.some(onUs)) return "hold";
  if (rim.length) return "wave";
  if (out("navy").some((g) => g.order.k === "attack" || g.route.length > 0)) return "counter";
  return "deck";
}

/** Put a wing in a layer. A zone it holds moves with it, and so does the band a press will go back to. */
export function setLayer(g: Wing, l: Layer) {
  g.layer = l;
  if (g.order.k === "zone") g.order.layer = l;
  else if (g.order.k === "man" && g.order.back) g.order.back.layer = l;
}
/** Climb (+1) or dive (-1) one layer, no further than high or low. */
export const shiftLayer = (g: Wing, by: -1 | 1) => setLayer(g, g.layer + by > 0 ? 1 : g.layer + by < 0 ? -1 : 0);

export const ship = (w: World, id: number) => w.ships.find((s) => s.id === id && !s.dead);
export const wing = (w: World, id: number) => w.wings.find((g) => g.id === id);
export const alive = (g: Wing) => g.craft.filter((c) => !c.dead);
/** Whether any of a wing's craft still fly, without building the list. */
const flies = (g: Wing) => g.craft.some((c) => !c.dead);
export const flagship = (w: World) => ship(w, w.flagship);

export function say(w: World, side: Side, who: string, line: string) {
  w.comms.push({ t: w.t, side, who, say: line });
  if (w.comms.length > 60) w.comms.splice(0, w.comms.length - 60);
}

export function fx(w: World, k: FxKind, side: Side, x1: number, z1: number, x2 = x1, z2 = z1, y = 0) {
  w.fx.push({ n: ++w.fxN, k, side, x1, z1, x2, z2, y });
  if (w.fx.length > 900) w.fx.splice(0, w.fx.length - 900);
}

const powered = (w: World, side: Side, k: "trance") => side === "navy" && k === "trance" && w.t < w.tranceUntil;

/** Where a thing is: a ship, a wing's anchor, or the planet (-1). */
function pos(w: World, id: number, is: "ship" | "wing"): { x: number; z: number } | null {
  if (id === -1) return w.planet;
  if (is === "ship") return ship(w, id) ?? null;
  const g = wing(w, id);
  return g && g.state === "out" && flies(g) ? g : null;
}

/** The middle of a wing's zone: off its home ship (the side's flagship once that is gone). */
export function zoneCentre(w: World, g: Wing, o: { a: number; out: number }) {
  const s = ship(w, g.home) ?? flagshipOf(w, g.side) ?? g;
  // `out` is in the small map's units: on a big one the zones reach as far as the craft fly.
  const out = o.out * w.scale.craft;
  return { x: s.x + dm.cos(o.a) * out, z: s.z + dm.sin(o.a) * out };
}

/** A wing's reach in a zone, across its lobe. */
const zoneReach = (w: World, g: Wing) => ZONE.gun * w.scale.craft + craftSpeed(w, g.role) * PUSH[g.push].react;
/** A zone's lobe as a shape to draw: its anchor, half-lengths along and across `axis`. */
export const zoneGlow = (w: World, g: Wing, o: Extract<WingOrder, { k: "zone" }>) => ({ ...zoneCentre(w, g, o), along: zoneReach(w, g) * ZONE.stretch, across: zoneReach(w, g), axis: o.axis, alt: g.alt });

/** One zone wing's field, to ask at points at height `alt`. What the points share is worked out once, so ask it many. */
function lobe(w: World, g: Wing, o: Extract<WingOrder, { k: "zone" }>) {
  const c = zoneCentre(w, g, o), reach = zoneReach(w, g), cos = dm.cos(o.axis), sin = dm.sin(o.axis);
  return (x: number, z: number, alt: number) => {
    const near = touch(g.alt, alt);
    if (!near) return 0;
    const dx = x - c.x, dz = z - c.z;
    const along = (dx * cos + dz * sin) / (reach * ZONE.stretch), across = (dz * cos - dx * sin) / reach;
    return dm.exp(-(along * along + across * across)) * near;
  };
}

/** How well `side`'s zones cover a point at height `alt`: their fields added up, so overlaps are strong and a seam
 *  between two lobes (or two layers) is thin. */
export function coverage(w: World, side: Side, x: number, z: number, alt = 0) {
  let sum = 0;
  for (const g of w.wings) if (g.side === side && g.state === "out" && g.order.k === "zone" && flies(g)) sum += lobe(w, g, g.order)(x, z, alt);
  return sum;
}

/** A zone wing's next target: it keeps the one it has while that stays inside its own field, else takes its chance at
 *  each enemy wing there, the best covered first. */
function zonePick(w: World, g: Wing, o: Extract<WingOrder, { k: "zone" }>, dt: number) {
  const field = lobe(w, g, o);
  const inField = (f: Wing | undefined): f is Wing => !!f && f.side !== g.side && f.state === "out" && flies(f) && sees(w, g.side, f.id) && field(f.x, f.z, f.alt) >= ZONE.floor;
  if (inField(wing(w, o.on))) return;
  o.on = 0;
  const found = w.wings.filter(inField).map((f) => ({ f, v: coverage(w, g.side, f.x, f.z, f.alt) * (f.role === preyOf(g) ? 1.4 : 1) })).sort((a, b) => b.v - a.v);
  const got = found.find((c) => rand(w) < ZONE.rate * c.v * c.v * dt);
  if (got) o.on = got.f.id;
}

/** A band's wing leaves it: the danger man for any bomber it sees (for as long as it sees it), any other for
 *  `PRESS.len` s when one of its triggers fires. One chaser a foe. */
function pressPick(w: World, g: Wing, o: ZoneOrder) {
  if (!o.danger && (!o.press?.length || w.t < (o.rest ?? 0))) return;
  const chased = new Set(w.wings.flatMap((m) => (m.side === g.side && m.order.k === "man" ? [m.order.target] : [])));
  const foes = w.wings.filter((f) => f.side !== g.side && f.state === "out" && flies(f) && sees(w, g.side, f.id) && !chased.has(f.id));
  const field = lobe(w, g, o), inBand = (f: Wing) => field(f.x, f.z, f.alt) >= ZONE.floor;
  const near = (f: Wing) => dist(g.x, g.z, f.x, f.z);
  const byNear = (fs: Wing[]) => fs.sort((a, b) => near(a) - near(b))[0];
  if (o.danger) {
    const b = byNear(foes.filter((f) => f.role === "bomber"));
    if (b) g.order = { k: "man", target: b.id, back: { ...o, on: 0, layer: g.layer }, until: 1e9 };
    return;
  }
  const has = (t: Trigger) => o.press!.includes(t);
  const f = (has("bomber") ? byNear(foes.filter((f) => f.role === "bomber" && inBand(f))) : undefined)
    ?? (has("alone") ? byNear(foes.filter((f) => inBand(f) && !w.wings.some((m) => m !== f && m.side === f.side && m.state === "out" && dist(m.x, m.z, f.x, f.z) < PRESS.alone))) : undefined)
    ?? (has("launch") ? byNear(foes.filter((f) => w.t - f.launchAt < PRESS.fresh && ship(w, f.home)?.kind === "carrier" && near(f) < PRESS.reach)) : undefined);
  if (f) g.order = { k: "man", target: f.id, back: { ...o, on: 0, layer: g.layer }, until: w.t + PRESS.len };
}

// ---------------------------------------------------------------- damage

/** A hit on a ship from bearing `fromX, fromZ`: shields take it first, best from the front; the flank and the rear
 *  get more through, and two hits from far-apart arcs inside four seconds split the shields (both halve). */
export function hitShip(w: World, s: Ship, dmg: number, fromX: number, fromZ: number, bypass = 0, side: Side = s.side === "navy" ? "rim" : "navy", src: DmgSrc = "guns") {
  if (s.dead) return;
  w.stats.dealt[side][src] += dmg;
  if (src === "mines") s.strikes = (s.strikes ?? 0) + 1;
  if (src === "torps") s.torped = (s.torped ?? 0) + 1;
  const bearing = wrap(dm.atan2(fromZ - s.z, fromX - s.x) - s.a);
  const off = Math.abs(bearing);
  // How well the shield holds from this arc: 1 dead ahead, 0.4 from behind.
  let hold = off < Math.PI / 4 ? 1 : off < (3 * Math.PI) / 4 ? 0.72 : 0.4;
  if (side === "navy" && w.t < w.foresightUntil && hold < 1) hold *= 0.8;
  s.hits = s.hits.filter((h) => w.t - h.t < 4);
  if (s.hits.some((h) => Math.abs(wrap(h.b - bearing)) > (100 * Math.PI) / 180) && w.t >= s.splitUntil) {
    s.splitUntil = w.t + 6;
    w.stats.splits++;
    if (side === "navy") say(w, "navy", "Tactical", `${s.name}'s shields are split. Pour it on.`);
    else if (s.id === w.flagship) say(w, "navy", "Shields", "They're hitting us from both sides, shields split!");
  }
  s.hits.push({ b: bearing, t: w.t });
  if (w.t < s.splitUntil) hold *= 0.5;
  const through = dmg * Math.max(bypass, 1 - hold);
  let onShield = dmg - through;
  const soaked = Math.min(s.shield, onShield);
  s.shield -= soaked;
  onShield -= soaked;
  s.hull -= through + onShield;
  if (s.core) systems(w, s, through + onShield, src === "torps" && off >= (3 * Math.PI) / 4 ? dmg * bypass : 0);
  s.lastHit = w.t;
  if (s.hull <= 0) sink(w, s);
}

/** What a hit past a capital ship's shields does to its systems, on top of the hull: with the shields down it wears the
 *  drive and then the engines. While they hold, the drive sits at the stern, so what a torpedo from astern slips past
 *  them (`stern`) hits it directly. A carrier whose engines are going holds together until it has gone cornered. */
function systems(w: World, s: Ship, dmg: number, stern: number) {
  const c = s.core!, before = { drive: c.drive, engine: c.engine };
  const take = (part: "drive" | "engine", most: number) => { const n = Math.min(c[part], most); c[part] -= n; dmg -= n; };
  if (s.shield <= 0) { take("drive", dmg); if (!c.drive) take("engine", dmg); }
  else take("drive", Math.min(stern, dmg));
  if (before.drive > 0 && c.drive <= 0) say(w, "navy", "Tactical", c.spool ? `${s.name}'s drive is dead. She isn't jumping anywhere.` : `${s.name}'s drive is dead.`);
  if (before.engine > 0 && c.engine <= 0) {
    if (c.surge.length) { c.diesAt = w.t + TAKEDOWN.warn; say(w, "navy", "Tactical", `${s.name}'s engines are going. She'll throw everything at us: get back into your zones.`); }
    else say(w, "navy", "Tactical", `${s.name} is dead in the water.`);
  }
  if (c.diesAt) s.hull = Math.max(s.hull, s.hullMax * TAKEDOWN.holds);
}

/** Whether a ship is at its own side's lane exit (anywhere will do where the ground has none). */
export const atExit = (w: World, s: Ship) => !w.ground?.exits || dist(s.x, s.z, w.ground.exits[s.side].x, w.ground.exits[s.side].z) < EXIT.r;

/** The jump spool, and the moment a carrier's engines die. */
function stepCore(w: World, s: Ship, dt: number) {
  const c = s.core!;
  if (c.diesAt && w.t >= c.diesAt) { c.diesAt = 0; cornered(w, s); }
  if (!c.spool || c.drive <= 0) return;
  c.spooled += dt;
  // With lane exits on the ground, a ship jumps from its own side's and nowhere else.
  if (c.spooled < c.spool || !atExit(w, s)) return;
  c.jumped = true; s.dead = true;
  fx(w, "jump", s.side, s.x + dm.cos(s.a) * 600, s.z + dm.sin(s.a) * 600, s.x, s.z);
  say(w, "navy", "Sensors", `${s.name} has jumped.`);
  // What was still aboard went with her.
  for (const g of w.wings) if (g.home === s.id && g.state !== "out") { g.state = "docked"; g.craft = []; }
}

/** A cornered carrier: the hangar empties at once at your flagship, the first flight to ram it. */
function cornered(w: World, s: Ship) {
  say(w, s.side, s.name, "Nowhere left to run. Everything off the deck, and take them with us!");
  for (const g of w.wings) if (g.home === s.id && g.state === "launching") g.launchAt = w.t;
  s.core!.surge.forEach((role, i) => {
    const g = addWing(w, s, role, nextCall(w, s.side), TAKEDOWN.flight, w.t);
    g.order = { k: "attack", target: w.flagship, targetIs: "ship" };
    g.push = "allin";
    g.dive = i === 0;
  });
}

export function sink(w: World, s: Ship) {
  s.dead = true; s.hull = 0;
  w.stats.shipsLost[s.side]++;
  fx(w, "bigboom", s.side, s.x, s.z, HULL[s.kind].r, 0);
  if (s.side === "rim") { w.focus = Math.min(100, w.focus + 15); say(w, "navy", "Tactical", s.kind === "tender" && !s.docked ? `Their tender ${s.name} is gone before it docked: no resupply for them.` : `${s.name} is breaking up.`); }
  else say(w, "navy", "Comms", `We've lost the ${s.name}.`);
  // Its wings have no deck to land on: they fight on.
  for (const g of w.wings) if (g.home === s.id && g.state !== "out") g.state = "out";
}

export function hitCraft(w: World, g: Wing, c: Craft, dmg: number) {
  if (c.dead) return;
  c.hp -= dmg;
  if (c.hp > 0) return;
  c.dead = true;
  fx(w, "boom", g.side, c.x, c.z, c.x, c.z, g.alt);
  if (g.side === "rim") { w.stats.rimCraftLost++; w.focus = Math.min(100, w.focus + 2.5); }
  else w.stats.navyCraftLost++;
  if (!alive(g).length) g.wipedAt = w.t;
  if (!alive(g).length && g.state === "out") say(w, g.side, g.name, g.side === "navy" ? `${g.name} wing is gone.` : "We're finished, scatter!");
}

// ---------------------------------------------------------------- capital ships

function steerShip(w: World, s: Ship, gx: number, gz: number, faceA: number | null, dt: number) {
  const h = HULL[s.kind], speed = hullSpeed(w, s), k = w.scale.spread;
  if (!speed) return;
  // A helm that knows a way round the mines (or what it should keep out of) takes it, at full way past each mouth.
  const way = w.ground && (skirt(w.ground, s.side, s, { x: gx, z: gz }, s.auto || s.order.k !== "move") ?? wayRound(w.ground, s.side, s, { x: gx, z: gz }));
  if (way) { gx = way.x; gz = way.z; faceA = null; }
  const d = dist(s.x, s.z, gx, gz);
  const want = d > 30 * k ? dm.atan2(gz - s.z, gx - s.x) : (faceA ?? s.a);
  const turnTo = d > 30 * k && faceA !== null && d < 160 * k ? faceA : want;
  const da = wrap(turnTo - s.a);
  s.a = wrap(s.a + clamp(da, -h.turn * dt, h.turn * dt));
  const speedWant = d > 30 * k ? speed * (way ? 1 : clamp(d / (200 * k), 0.25, 1)) * (Math.abs(wrap(want - s.a)) > 1.2 ? 0.35 : 1) : 0;
  s.v += clamp(speedWant - s.v, -speed * 0.3 * dt, speed * 0.3 * dt);
  if (!w.field) {
    const slow = (w.ground && mined(w.ground, s) ? BELT.slow : 1) * (inside(w.ground, "wreck", s) ? WRECK.slow : 1);
    const f = wellAt(w, s.x, s.z, dm.cos(s.a), dm.sin(s.a)), drift = s.v > 2 ? 1 : 0;
    s.x += (dm.cos(s.a) * s.v * slow * f.boost + f.ax * drift) * dt; s.z += (dm.sin(s.a) * s.v * slow * f.boost + f.az * drift) * dt;
    // Nothing flies into a moon: it slides round the rim, on the side its goal lies.
    for (const b of w.ground?.bodies ?? []) {
      const r = b.r + h.r, off = dist(b.x, b.z, s.x, s.z);
      if (off >= r) continue;
      const out = dm.atan2(s.z - b.z, s.x - b.x), round = out + (wrap(want - out) < 0 ? -1 : 1) * ((s.v * dt) / r);
      s.x = b.x + dm.cos(round) * r; s.z = b.z + dm.sin(round) * r;
    }
    return;
  }
  // In the theater a moving hull falls along the wells it crosses; one holding station keeps its place.
  const f = wellAt(w, s.x, s.z, dm.cos(s.a), dm.sin(s.a)), drift = s.v > 2 ? 1 : 0;
  s.x += (dm.cos(s.a) * s.v * f.boost + f.ax * drift) * dt;
  s.z += (dm.sin(s.a) * s.v * f.boost + f.az * drift) * dt;
  // A hull flown into a planet grinds along its upper air, bleeding speed, helm hard over for the rim on the side
  // its goal lies, until the goal is clear of the planet.
  if (outOfCores(w, s, h.r)) {
    s.v *= 1 - WELL.scrape * dt;
    const g = w.field.wells.find((g) => g.kind !== "rift" && dist(g.x, g.z, s.x, s.z) < g.core + h.r + 1);
    const out = g ? dm.atan2(s.z - g.z, s.x - g.x) : 0, off = wrap(want - out);
    if (g && Math.abs(off) > Math.PI / 2) s.a = wrap(s.a + clamp(wrap(out + Math.sign(off) * (Math.PI / 2) - s.a), -h.turn * 3 * dt, h.turn * 3 * dt));
  }
}

/** Where a ship of `side` shields `target` from: on the line from it to the nearest enemy capital, `k` of the way. */
function guardPoint(w: World, s: Ship, tx: number, tz: number, r: number) {
  const foe = nearestShip(w, s.side === "navy" ? "rim" : "navy", tx, tz, (o) => o.kind !== "station");
  if (!foe) return { x: tx, z: tz };
  const d = Math.max(1, dist(tx, tz, foe.x, foe.z));
  const k = Math.min(d * 0.5, r + 160 * w.scale.spread);
  return { x: tx + ((foe.x - tx) / d) * k, z: tz + ((foe.z - tz) / d) * k };
}

export function nearestShip(w: World, side: Side, x: number, z: number, ok: (s: Ship) => boolean = () => true) {
  let best: Ship | undefined, bd = Infinity;
  for (const s of w.ships) if (!s.dead && s.side === side && ok(s)) { const d = dist(x, z, s.x, s.z); if (d < bd) { bd = d; best = s; } }
  return best;
}

/** The spot in low orbit a raking ship fires from: the planet's rim on the side it comes from. */
export function orbitPoint(w: World, s: { x: number; z: number }) {
  const p = w.planet, d = Math.max(1, dist(p.x, p.z, s.x, s.z)), r = p.r + 230;
  return { x: p.x + ((s.x - p.x) / d) * r, z: p.z + ((s.z - p.z) / d) * r };
}

function moveShip(w: World, s: Ship, dt: number) {
  if (boardable(s)) { s.v = 0; return; }
  const o = s.order;
  if (o.k === "hold") return steerShip(w, s, s.x, s.z, null, dt);
  if (o.k === "move") {
    const p = o.via?.[0];
    if (p && dist(s.x, s.z, p.x, p.z) < 240 * w.scale.spread) o.via!.shift();
    else if (p) return steerShip(w, s, p.x, p.z, null, dt);
    return steerShip(w, s, o.x, o.z, null, dt);
  }
  if (o.k === "lane") return steerShip(w, s, w.lane.x, w.lane.z, null, dt);
  if (o.k === "rake") {
    const at = orbitPoint(w, s);
    const toPlanet = dm.atan2(w.planet.z - s.z, w.planet.x - s.x);
    return steerShip(w, s, at.x, at.z, wrap(toPlanet + Math.PI / 2), dt);
  }
  if (o.k === "guard") {
    const t = o.target === -1 ? w.planet : ship(w, o.target);
    if (!t) { s.order = { k: "hold" }; return; }
    const g = guardPoint(w, s, t.x, t.z, o.target === -1 ? w.planet.r : HULL[(t as Ship).kind].r);
    return steerShip(w, s, g.x, g.z, null, dt);
  }
  const t = ship(w, o.target);
  if (!t) { s.order = { k: "hold" }; return; }
  if (o.k === "flank" && !o.reached) {
    if (dist(s.x, s.z, o.wx, o.wz) < 120 * w.scale.spread) o.reached = true;
    return steerShip(w, s, o.wx, o.wz, null, dt);
  }
  // Engage: sit at 70% of gun range, side on.
  const range = gunRange(w, s) * 0.7, d = Math.max(1, dist(s.x, s.z, t.x, t.z));
  const toT = dm.atan2(t.z - s.z, t.x - s.x);
  const side = wrap(s.a - toT) > 0 ? 1 : -1;
  const face = wrap(toT + (side * Math.PI) / 2);
  const at = { x: t.x - ((t.x - s.x) / d) * range, z: t.z - ((t.z - s.z) / d) * range }, stand = w.ground ? offMines(w.ground, s, at) : at;
  steerShip(w, s, stand.x, stand.z, d < range * 1.25 ? face : null, dt);
}

/** How much of a ship's guns bear on a bearing: broadside full, ahead some, astern little. */
export function bearFactor(s: Ship, tx: number, tz: number) {
  const b = Math.abs(wrap(dm.atan2(tz - s.z, tx - s.x) - s.a));
  const side = dm.sin(b);
  if (s.kind === "station") return 1;
  return b > (3 * Math.PI) / 4 ? 0.3 : side > 0.7 ? 1 : 0.55;
}

function shipGuns(w: World, s: Ship, dt: number) {
  const h = HULL[s.kind];
  if (w.t < s.stunUntil) return;
  // Shields come back after three quiet seconds.
  if (w.t - s.lastHit > 3) s.shield = Math.min(s.shieldMax, s.shield + s.shieldMax * 0.03 * dt);
  pointDefence(w, s, dt);
  if (!h.guns) return;
  s.gunCd -= dt;
  if (s.gunCd > 0) return;
  s.gunCd = 2;
  const vol = h.guns * 2;
  if (s.order.k === "rake") {
    const at = orbitPoint(w, s);
    if (dist(s.x, s.z, at.x, at.z) < 260 * w.scale.spread) { s.loudUntil = w.t + 4; return rake(w, s, vol); }
  }
  const foeSide: Side = s.side === "navy" ? "rim" : "navy";
  const o = s.order;
  // You can't shoot what you can't see (the theater's fog); firing gives you away for four seconds.
  const want = o.k === "engage" || o.k === "flank" ? ship(w, o.target) : s.focus ? ship(w, s.focus) : undefined;
  const range = gunRange(w, s);
  const target = want && dist(s.x, s.z, want.x, want.z) <= range && sees(w, s.side, want.id) ? want : nearestShip(w, foeSide, s.x, s.z, (t) => dist(s.x, s.z, t.x, t.z) <= range && sees(w, s.side, t.id));
  if (target) {
    let f = bearFactor(s, target.x, target.z);
    if (o.k === "engage" && o.broadside && f === 1) f = 1.4;
    s.loudUntil = w.t + 4;
    // Fire out of the dark: a hull that can't see the gun can't turn its shields to it or dodge.
    const dark = !sees(w, target.side, s.id);
    hitShip(w, target, vol * f * (dark ? DARK.dmg : 1) * coverAt(w.ground, s, target), s.x, s.z, dark ? DARK.bypass : 0, s.side);
    const n = Math.round(3 + f * 4);
    for (let i = 0; i < n; i++) {
      const sp = HULL[target.kind].r * 0.8;
      fx(w, "bolt", s.side, s.x + (rand(w) - 0.5) * h.r, s.z + (rand(w) - 0.5) * h.r * 0.5, target.x + (rand(w) - 0.5) * sp, target.z + (rand(w) - 0.5) * sp);
    }
    return;
  }
  // No ship in range: the batteries walk onto a wing (they are poor at it, and only at a craft's range).
  const g = w.wings.find((g) => g.side === foeSide && g.state === "out" && alive(g).length && dist(s.x, s.z, g.x, g.z) < h.range * (s.reach ?? 1) * 0.6 * w.scale.craft && sees(w, s.side, g.id));
  if (g) {
    const c = alive(g)[Math.floor(rand(w) * alive(g).length)];
    if (rand(w) < 0.12) hitCraft(w, g, c, 30);
    fx(w, "bolt", s.side, s.x, s.z, c.x + (rand(w) - 0.5) * 40, c.z + (rand(w) - 0.5) * 40);
  }
}

function rake(w: World, s: Ship, vol: number) {
  const p = w.planet;
  // Lumidian hulls parked on the line to the planet take the fire meant for the land, 70% of it.
  const shield = w.ships.find((o) => !o.dead && o.side !== s.side && o.kind !== "station" && segDist(s.x, s.z, p.x, p.z, o.x, o.z) < HULL[o.kind].r + 60 && dist(s.x, s.z, o.x, o.z) < dist(s.x, s.z, p.x, p.z));
  let toLand = vol * 0.9;
  if (shield) {
    hitShip(w, shield, toLand * 0.7, s.x, s.z, 0, s.side, "rake");
    toLand *= 0.3;
    fx(w, "bolt", s.side, s.x, s.z, shield.x, shield.z);
  }
  // The orbital bastion's shield over the base: while it stands, a quarter gets through.
  const bastion = w.ships.find((o) => !o.dead && o.kind === "station" && o.side !== s.side);
  if (bastion) toLand *= 0.25;
  w.stats.dealt[s.side].rake += Math.min(p.base, toLand);
  p.base = Math.max(0, p.base - toLand);
  for (let i = 0; i < 6; i++) {
    const a = dm.atan2(s.z - p.z, s.x - p.x) + (rand(w) - 0.5) * 0.9;
    fx(w, "rake", s.side, s.x + (rand(w) - 0.5) * 80, s.z + (rand(w) - 0.5) * 40, p.x + dm.cos(a) * p.r * 0.8, p.z + dm.sin(a) * p.r * 0.8);
  }
}

function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number) {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
  const k = clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1);
  return dist(px, pz, ax + vx * k, az + vz * k);
}

/** The point defence cannons: a few bursts a second at torpedoes first, then craft. A loose wing is hard to track. */
function pointDefence(w: World, s: Ship, dt: number) {
  const h = HULL[s.kind], reach = pdRange(w, s.kind);
  let shots = h.pd * dt;
  const foe: Side = s.side === "navy" ? "rim" : "navy";
  while (shots > 0) {
    if (shots < 1 && rand(w) > shots) break;
    shots -= 1;
    const t = w.torps.find((t) => !t.dead && t.side === foe && dist(s.x, s.z, t.x, t.z) < reach);
    if (t) {
      fx(w, "pdc", s.side, s.x, s.z, t.x, t.z);
      // A torpedo run from low comes in under a carrier's belly, where half her mounts can't bear.
      if (rand(w) < 0.32 * (t.alt < -0.5 && s.kind === "carrier" ? LAYER.belly : 1)) { t.dead = true; w.stats.torpsShot++; fx(w, "boom", foe, t.x, t.z, t.x, t.z, t.alt); }
      continue;
    }
    const g = w.wings.find((g) => g.side === foe && g.state === "out" && g.craft.some((c) => !c.dead && dist(s.x, s.z, c.x, c.z) < reach));
    if (!g) break;
    const c = g.craft.find((c) => !c.dead && dist(s.x, s.z, c.x, c.z) < reach)!;
    fx(w, "pdc", s.side, s.x, s.z, c.x, c.z);
    const evade = g.formation === "loose" ? 0.5 : g.formation === "tight" ? 1.3 : 1;
    if (rand(w) < 0.16 * evade) hitCraft(w, g, c, 14);
  }
}

// ---------------------------------------------------------------- wings

/** A craft's place in its wing's formation, `face` the way the wing faces (a unit vector). In lines (`scale`'s, `k` its craft
 *  scale) screen is a line abreast `LINE.space` apart, tight a wedge (the leader ahead, pairs swept back), loose a
 *  wide, ragged line. Without, the close dogfight formations: a chevron, a short screen, a scatter. */
const slot = (g: Wing, i: number, n: number, face: { x: number; z: number }, scale: Scale = BIG) => {
  const px = -face.z, pz = face.x, fx_ = face.x, fz = face.z, sp = LINE.space * scale.craft;
  if (!scale.lines) {
    if (g.formation === "tight") { const rank = Math.ceil(i / 2), sideS = i % 2 ? 1 : -1; return { x: -fx_ * rank * 14 + px * sideS * rank * 12, z: -fz * rank * 14 + pz * sideS * rank * 12 }; }
    if (g.formation === "screen") { const k = (i - (n - 1) / 2) * 32; return { x: px * k, z: pz * k }; }
    const a = i * 2.39996, r = 30 + (i % 3) * 24;
    return { x: dm.cos(a) * r, z: dm.sin(a) * r };
  }
  if (g.formation === "tight") {
    const rank = Math.ceil(i / 2), sideS = i % 2 ? 1 : -1;
    return { x: -fx_ * rank * sp * 0.5 + px * sideS * rank * sp * 0.8, z: -fz * rank * sp * 0.5 + pz * sideS * rank * sp * 0.8 };
  }
  const across = (i - (n - 1) / 2) * sp * (g.formation === "loose" ? 1.6 : 1);
  // Loose: every other craft a little ahead or behind, fixed per craft so it doesn't jitter.
  const ahead = g.formation === "loose" ? (i % 2 ? 1 : -1) * sp * 0.6 : 0;
  return { x: px * across + fx_ * ahead, z: pz * across + fz * ahead };
};

/** A dogfight's foe for craft `c` (the small map, without lines): a zone or a shadow goes only for its mark (and
 *  whatever is already under its guns); anything else, what comes inside its push's reach of `centre`. */
function dogfightFoe(w: World, g: Wing, c: Craft, centre: { x: number; z: number }) {
  const fights = g.state === "out" && g.role !== "bomber" && g.role !== "scout" && !g.dive;
  const o = g.order, mark = o.k === "man" ? o.target : o.k === "zone" ? o.on : null;
  let foe = !fights ? null
    : mark === null ? nearestFoeCraft(w, g, centre.x, centre.z, PUSH[g.push].engage, preyOf(g))
    : nearestFoeCraft(w, g, c.x, c.z, 420, undefined, w.wings.filter((f) => f.id === mark)) ?? (o.k === "zone" ? nearestFoeCraft(w, g, c.x, c.z, ZONE.gun) : null);
  if (o.k === "attack" && o.targetIs === "wing" && g.role !== "bomber") {
    const tg = wing(w, o.target);
    const tc = tg && alive(tg).sort((p, q) => dist(c.x, c.z, p.x, p.z) - dist(c.x, c.z, q.x, q.z))[0];
    if (tg && tc && touch(g.alt, tg.alt) && dist(c.x, c.z, tc.x, tc.z) < 420) foe = { g: tg, c: tc };
  }
  return foe;
}

/** The wing `g` turns its line to face: its mark (a shadow's man, a zone's pick, a wing it was sent at) once that is
 *  near, or else the nearest foe inside its push's reach of `centre`. Bombers, scouts and rammers face nobody. */
function frontOf(w: World, g: Wing, centre: { x: number; z: number }): Wing | null {
  if (g.state !== "out" || g.role === "bomber" || g.role === "scout" || g.dive) return null;
  const o = g.order, k = w.scale.craft;
  const mark = o.k === "man" ? o.target : o.k === "zone" ? o.on : o.k === "attack" && o.targetIs === "wing" ? o.target : null;
  if (mark === null) return nearestFoeCraft(w, g, centre.x, centre.z, PUSH[g.push].engage * k, preyOf(g))?.g ?? null;
  return nearestFoeCraft(w, g, g.x, g.z, (420 + LINE.stand) * k, undefined, w.wings.filter((f) => f.id === mark))?.g
    ?? (o.k === "zone" ? nearestFoeCraft(w, g, g.x, g.z, LINE.gun * k)?.g ?? null : null);
}

/** Where the wing is headed now: its order's target, by way of its approach waypoint. */
function wingGoal(w: World, g: Wing): { x: number; z: number } | null {
  const home = ship(w, g.home);
  if (g.state === "returning") return home ?? null;
  const o = g.order;
  if (o.k === "return") return home ?? null;
  if (g.route.length) return g.route[0];
  if (o.k === "patrol") return o;
  if (o.k === "zone") return (o.on ? pos(w, o.on, "wing") : null) ?? zoneCentre(w, g, o);
  if (o.k === "man") return pos(w, o.target, "wing");
  const t = pos(w, o.target, o.targetIs);
  if (!t) return null;
  if (o.k === "escort") {
    // Ride on the threat side of the charge.
    const foe = nearestShip(w, g.side === "navy" ? "rim" : "navy", t.x, t.z);
    if (!foe) return t;
    const d = Math.max(1, dist(t.x, t.z, foe.x, foe.z)), k = (o.targetIs === "ship" ? 160 : 50) * w.scale.craft;
    return { x: t.x + ((foe.x - t.x) / d) * k, z: t.z + ((foe.z - t.z) / d) * k };
  }
  // Waiting at the waypoint until the play releases the group.
  if (g.waypoint) return g.waypoint;
  if (g.role === "bomber" && o.targetIs === "ship") {
    // Bombers stand off at launch range on their approach side.
    const d = Math.max(1, dist(g.x, g.z, t.x, t.z));
    return d > TORP.launch * w.scale.craft * 0.8 ? t : { x: g.x, z: g.z };
  }
  return t;
}

/** The waypoint of an approach on a ship: off its left or right flank, or behind it. */
export function approachPoint(w: World, from: { x: number; z: number }, target: Ship, how: Approach) {
  if (how === "direct") return null;
  const r = 760 * w.scale.craft;
  if (how === "rear" && !w.scale.lines) return { x: target.x - dm.cos(target.a) * r, z: target.z - dm.sin(target.a) * r };
  if (how === "rear") {
    // On the big map, astern on the quarter nearer the attacker: the long run there passes wide of the ship's guns,
    // not over her. Halfway into the stern arc (`hitShip`'s last 45 degrees), so a whole line abreast looses from
    // inside it and a stern run still reaches the drive under her shields.
    const side = Math.sign(-dm.sin(target.a) * (from.x - target.x) + dm.cos(target.a) * (from.z - target.z)) || 1, q = target.a + Math.PI - side * Math.PI / 8;
    return { x: target.x + dm.cos(q) * r, z: target.z + dm.sin(q) * r };
  }
  // Left and right as the attacker sees it, coming from `from`.
  const a = dm.atan2(target.z - from.z, target.x - from.x) + (how === "left" ? -1 : 1) * 1.25;
  return { x: target.x - dm.cos(a) * r, z: target.z - dm.sin(a) * r };
}

function launch(w: World, g: Wing) {
  const home = ship(w, g.home);
  if (!home) { g.state = "out"; return; }
  if (w.t < g.launchAt) return;
  g.state = "out";
  g.x = home.x; g.z = home.z; g.alt = 0;
  const stats = CRAFT[g.role];
  if (!g.craft.length) for (let i = 0; i < g.size; i++) g.craft.push({ id: w.nextId++, x: 0, z: 0, vx: dm.cos(home.a) * 40, vz: dm.sin(home.a) * 40, hp: stats.hp, dead: false, torps: stats.torps, cd: rand(w) * 2, foe: 0 });
  for (const c of alive(g)) { c.x = home.x + (rand(w) - 0.5) * 50; c.z = home.z + (rand(w) - 0.5) * 50; c.torps = stats.torps; c.hp = stats.hp; }
  say(w, g.side, g.name, g.side === "navy" ? `${g.name} wing, launching.` : `${g.name} flight is up.`);
}

const preyOf = (g: Wing): Role | undefined => (g.role === "interceptor" ? "bomber" : undefined);

/** The nearest enemy craft within `r` that `g` sees and can touch, from `among` (every wing unless told). */
function nearestFoeCraft(w: World, g: Wing, x: number, z: number, r: number, prefer?: Role, among: Wing[] = w.wings) {
  let best: { g: Wing; c: Craft } | null = null, bd = r;
  for (const o of among) {
    if (o.side === g.side || o.state !== "out" || !sees(w, g.side, o.id) || !touch(g.alt, o.alt)) continue;
    for (const c of o.craft) {
      if (c.dead) continue;
      const d = dist(x, z, c.x, c.z) * (prefer && o.role === prefer ? 0.6 : 1);
      if (d < bd) { bd = d; best = { g: o, c }; }
    }
  }
  return best;
}

/** A wing that has pressed as hard as it was told falls back: home to its deck, or onto its side's flagship with no
 *  deck left. */
function breakOff(w: World, g: Wing) {
  const home = ship(w, g.home);
  g.waypoint = null; g.route = []; g.later = null; g.group = 0; g.brokeAt = w.t; g.pressOn = 0;
  if (home) { g.state = "returning"; g.order = { k: "return" }; }
  else { const fl = flagshipOf(w, g.side); g.order = fl ? { k: "escort", target: fl.id, targetIs: "ship" } : { k: "patrol", x: g.x, z: g.z }; }
  say(w, g.side, g.name, g.side === "navy" ? (g.push === "probe" ? "Felt them out. Falling back." : "Too hot. Breaking off.") : "Pull back! Pull back!");
}

function stepWing(w: World, g: Wing, dt: number) {
  if (g.state === "docked") return;
  // A hangar with marines in it launches nothing.
  if (g.state === "launching") return w.capture?.target === g.home ? undefined : launch(w, g);
  if (w.hunt && (g.state === "out" || (g.state === "returning" && w.t - g.brokeAt < EXPOSE.tail)) && !g.dive) expose(w, g, dt);
  const live = alive(g);
  if (!live.length) {
    // A wing wiped out is rebuilt from its ship's spare craft 20 s later, while the ship lives.
    const home = ship(w, g.home);
    if (home && home.reserve >= 2 && w.capture?.target !== home.id && g.craft.length && w.t - g.wipedAt > (boardable(home) ? TAKEDOWN.rebuild : 20)) {
      g.size = Math.min(g.size, home.reserve); home.reserve -= g.size;
      g.craft = []; g.state = "launching"; g.launchAt = boardable(home) ? w.t + 2 : relaunch(w, w.t + 2); g.waypoint = null; g.later = null; g.route = [];
      g.order = { k: "escort", target: home.id, targetIs: "ship" };
      g.dive = false;
    }
    return;
  }
  const st = CRAFT[g.role];
  // A shadow flies its man's layer and an escort its charge's, a zone the layer it is held in; then the wing climbs
  // or dives toward it.
  const lead = g.order.k === "man" || (g.order.k === "escort" && g.order.targetIs === "wing") ? wing(w, g.order.target) : undefined;
  if (lead && flies(lead)) g.layer = lead.layer;
  else if (g.order.k === "zone" && g.order.layer !== undefined) g.layer = g.order.layer;
  g.alt += clamp(g.layer - g.alt, -dt / LAYER.shift, dt / LAYER.shift);
  // A press over (or its man lost) goes back to its band, to rest there before the next.
  if (g.state === "out" && g.order.k === "man" && g.order.back && (w.t >= (g.order.until ?? 1e9) || !(pos(w, g.order.target, "wing") && sees(w, g.side, g.order.target)))) {
    g.order = { ...g.order.back, rest: g.order.back.danger ? 0 : w.t + PRESS.rest };
  }
  // A shadow that loses its man (out of sight, home or dead) holds the space it is in.
  if (g.state === "out" && g.order.k === "man" && !(pos(w, g.order.target, "wing") && sees(w, g.side, g.order.target))) {
    const s = ship(w, g.home) ?? flagshipOf(w, g.side) ?? g;
    const a = dm.atan2(g.z - s.z, g.x - s.x);
    g.order = { k: "zone", a, out: dist(s.x, s.z, g.x, g.z) / w.scale.craft, axis: a, on: 0 };
  }
  if (g.state === "out" && g.order.k === "zone") { pressPick(w, g, g.order); if (g.order.k === "zone") zonePick(w, g, g.order, dt); }

  // Out of torpedoes: bombers go home to rearm.
  if (g.role === "bomber" && g.state === "out" && live.every((c) => c.torps === 0) && ship(w, g.home)) {
    g.state = "returning";
    say(w, g.side, g.name, g.side === "navy" ? "Racks empty, heading home." : "Out of fish, coming back.");
  }
  // How hard it goes: on an attack, its push's clock runs from first contact, and past its time, or its losses, the
  // wing breaks off and goes home (all in: never).
  if (g.state === "out" && g.order.k === "attack" && g.breaks && !g.dive) {
    const o = g.order, p = PUSH[g.push], t = pos(w, o.target, o.targetIs);
    if (g.pressOn !== o.target) { g.pressOn = o.target; g.pressFrom = 0; g.pressSize = live.length; }
    if (!g.pressFrom && t && (live.some((c) => c.foe) || dist(g.x, g.z, t.x, t.z) < (TORP.launch + 100) * w.scale.craft)) g.pressFrom = w.t;
    if ((g.pressFrom && w.t - g.pressFrom > p.len) || 1 - live.length / Math.max(1, g.pressSize) >= p.loss + 1e-9) breakOff(w, g);
  }
  let goal = wingGoal(w, g);
  // Scouts are eyes, not guns: with enemy fighters closing, they run, and come back once clear.
  if (g.role === "scout" && g.state === "out") {
    const threat = nearestFoeCraft(w, g, g.x, g.z, 550 * w.scale.craft);
    if (threat) { const d = Math.max(1, dist(g.x, g.z, threat.c.x, threat.c.z)); goal = { x: g.x + ((g.x - threat.c.x) / d) * 500 * w.scale.craft, z: g.z + ((g.z - threat.c.z) / d) * 500 * w.scale.craft }; }
  }
  // A target that died: fall back to escorting home.
  if (!goal && g.state === "out") {
    const home = ship(w, g.home) ?? flagshipOf(w, g.side);
    g.order = home ? { k: "escort", target: home.id, targetIs: "ship" } : { k: "patrol", x: g.x, z: g.z };
    g.waypoint = null; g.route = [];
    return;
  }
  // Two wings that meet stand off as lines: the anchor holds `LINE.stand` from the wing it faces, on its own side.
  // Bombers and scouts don't shoot back, so a wing sent after them (a hunt, a zone, a shadow) closes to point blank.
  const o = g.order;
  const chargePos = o.k === "escort" ? pos(w, o.target, o.targetIs) : null;
  const front = w.scale.lines ? frontOf(w, g, chargePos && g.push === "probe" ? chargePos : g) : null;
  const P = w.scale.craft;
  const order = goal;
  if (front) {
    const sent = o.k === "man" || o.k === "zone" || (o.k === "attack" && o.targetIs === "wing");
    const d = Math.max(1, dist(g.x, g.z, front.x, front.z)), k = (LINE.stand * P * (sent && (front.role === "bomber" || front.role === "scout") ? 0.3 : 1)) / d;
    goal = { x: front.x + (g.x - front.x) * k, z: front.z + (g.z - front.z) * k };
  }
  if (goal) {
    // A wing keeps out of a black hole too, whatever it was sent at.
    const past = w.ground?.wells.length ? skirt({ ...w.ground, anomalies: w.ground.anomalies.filter((a) => a.kind === "hole") }, g.side, g, goal, true) : null, to = past ?? goal;
    const d = dist(g.x, g.z, to.x, to.z);
    const sp = st.speed * P * (g.formation === "tight" ? 1.05 : 1) * (goal ? wellAt(w, g.x, g.z, to.x - g.x, to.z - g.z) : wellAt(w, g.x, g.z)).boost;
    if (d > 1) { const k = Math.min(1, (sp * dt) / d); g.x += (to.x - g.x) * k; g.z += (to.z - g.z) * k; }
    outOfCores(w, g, 40);
    // On a drawn route: past this point, on to the next. The group's clock starts once the route is flown.
    if (g.route.length && goal === g.route[0] && dist(g.x, g.z, goal.x, goal.z) < 40 * P) { g.route.shift(); if (!g.route.length) g.groupAt = w.t; }
    if (g.state === "returning" && d < 60 * P) {
      const home = ship(w, g.home);
      // A ship dead in the water throws her flights straight back up; any other deck holds them in the hunt.
      // A tender docked beside her rearms them on the spot.
      g.state = "launching"; g.launchAt = home && boardable(home) ? w.t + 2 : relaunch(w, w.t + (home && tendedBy(w, home) ? TENDER.rearm : 6));
      g.order = { k: "escort", target: g.home, targetIs: "ship" }; g.waypoint = null; g.route = [];
      for (const c of live) { c.torps = st.torps; c.hp = st.hp; }
      return;
    }
  }
  // The way the wing faces: the line it meets, else where it is going, else (holding) what it was sent at.
  const at = o.k === "attack" ? pos(w, o.target, o.targetIs) : null;
  const toward = w.scale.lines ? front ?? (order && dist(g.x, g.z, order.x, order.z) > 1 ? order : at) : goal;
  const heading = toward ? dm.atan2(toward.z - g.z, toward.x - g.x) : 0, face = { x: dm.cos(heading), z: dm.sin(heading) };
  const tranceMul = powered(w, g.side, "trance") ? 1.35 : g.side === "rim" && w.t < w.tranceUntil ? 0.8 : 1;
  const atk = PUSH[g.push].hit;
  // A strafing run: close on a hull, the line breaks and each craft goes in on it.
  const lines = w.scale.lines;
  const prey = lines && o.k === "attack" && o.targetIs === "ship" && g.role !== "bomber" && !front ? ship(w, o.target) : undefined;
  const strafe = prey && dist(g.x, g.z, prey.x, prey.z) < LINE.gun * P * 2 ? prey : undefined;
  const ahead = front ? [front] : [];
  // The wing looses only its own side's torpedoes, so theirs are settled before its craft move.
  const theirs = g.role === "bomber" || g.role === "scout" ? [] : w.torps.filter((t) => !t.dead && t.side !== g.side);
  live.forEach((c, i) => {
    c.cd -= dt;
    // Who to shoot: in a line, the nearest of the wing it faces within gun range, else anything else that close.
    // Without lines, a dogfight: whatever comes inside its push's reach.
    const foe = lines
      ? front && (nearestFoeCraft(w, g, c.x, c.z, LINE.gun * P, undefined, ahead) ?? nearestFoeCraft(w, g, c.x, c.z, LINE.gun * P))
      : dogfightFoe(w, g, c, chargePos && g.push === "probe" ? chargePos : c);
    // Steer: every craft holds its slot in the line (a rammer or a strafer flies at its hull); in a dogfight it
    // goes for its foe.
    let dx: number, dz: number;
    if (strafe || (g.dive && prey)) { const t = (strafe ?? prey)!; dx = t.x + dm.cos(i * 2.4) * HULL[t.kind].r * 0.5; dz = t.z + dm.sin(i * 2.4) * HULL[t.kind].r * 0.5; }
    else if (foe && !lines) { dx = foe.c.x; dz = foe.c.z; }
    else { const s = slot(g, i, live.length, face, w.scale); dx = g.x + s.x; dz = g.z + s.z; }
    const want = dm.atan2(dz - c.z, dx - c.x), dd = dist(c.x, c.z, dx, dz);
    const well = wellsIn(w).length || w.field ? wellAt(w, c.x, c.z, dm.cos(want), dm.sin(want)) : null;
    const speed = st.speed * P * (foe && !lines ? 1.15 : clamp(dd / (30 * P), strafe ? 1 : 0.6, 1.4)) * (well?.boost ?? 1);
    const jink = g.formation === "loose" ? dm.sin(w.t * 3 + i) * 0.5 : 0;
    const tvx = dm.cos(want + jink) * speed, tvz = dm.sin(want + jink) * speed;
    c.vx += (tvx - c.vx) * Math.min(1, dt * 3.2) + (well?.ax ?? 0) * dt;
    c.vz += (tvz - c.vz) * Math.min(1, dt * 3.2) + (well?.az ?? 0) * dt;
    c.x += c.vx * dt; c.z += c.vz * dt;
    if (well) outOfCores(w, c, 20);
    c.foe = foe?.c.id ?? 0;
    if (g.state !== "out") return;
    // Guns on a craft.
    if (foe && (lines || dist(c.x, c.z, foe.c.x, foe.c.z) < 70)) {
      const foeTrance = foe.g.side === "navy" && powered(w, "navy", "trance") ? 0.8 : 1;
      const evade = foe.g.formation === "loose" ? 0.8 : foe.g.formation === "tight" ? 1.1 : 1;
      const foeDef = PUSH[foe.g.push].taken;
      const aim = lines ? 1 - (0.5 * dist(c.x, c.z, foe.c.x, foe.c.z)) / (LINE.gun * P) : 1;
      hitCraft(w, foe.g, foe.c, aim * st.dps * st.vs[foe.g.role] * atk * tranceMul * foeTrance * evade * foeDef * touch(g.alt, foe.g.alt) * dt * (0.55 + rand(w) * 0.5));
      if (c.cd <= 0) { c.cd = 0.35 + rand(w) * 0.3; fx(w, "gun", g.side, c.x, c.z, foe.c.x, foe.c.z, g.alt); }
      return;
    }
    // Shooting down torpedoes: escorts and interceptors near one.
    if (theirs.length) {
      const t = theirs.find((t) => !t.dead && dist(c.x, c.z, t.x, t.z) < 60 * P);
      if (t && rand(w) < (g.role === "escort" ? 0.9 : 0.5) * dt * 4 * touch(g.alt, t.alt)) { t.dead = true; w.stats.torpsShot++; fx(w, "gun", g.side, c.x, c.z, t.x, t.z, g.alt); fx(w, "boom", t.side, t.x, t.z, t.x, t.z, t.alt); return; }
    }
    if (o.k !== "attack" || o.targetIs !== "ship") return;
    const ts = ship(w, o.target);
    if (!ts) return;
    const d = dist(c.x, c.z, ts.x, ts.z);
    if (g.role === "bomber") {
      // Only once past the waypoint (staged): a flanking run looses from the flank.
      if (g.staged && c.torps > 0 && c.cd <= 0 && d < TORP.launch * P) {
        c.torps--; c.cd = 1.8 + rand(w);
        const a = dm.atan2(ts.z - c.z, ts.x - c.x);
        w.torps.push({ id: w.nextId++, side: g.side, x: c.x, z: c.z, vx: dm.cos(a) * TORP.speed * P, vz: dm.sin(a) * TORP.speed * P, target: ts.id, ttl: TORP.ttl, dead: false, alt: g.alt });
        if (w.t - g.saidAt > 6) { g.saidAt = w.t; say(w, g.side, g.name, g.side === "navy" ? "Torpedoes away!" : "Fish in the water!"); }
      }
      return;
    }
    // A rammer: the craft is the warhead.
    if (g.dive && d < HULL[ts.kind].r + 10 * P) {
      hitShip(w, ts, TAKEDOWN.dive, c.x, c.z, 0.3, g.side, "craft");
      return hitCraft(w, g, c, c.hp);
    }
    // Fighters strafing a hull: small, but it adds up and draws the point defence.
    if (d < HULL[ts.kind].r + 60 * P) {
      hitShip(w, ts, st.dps * st.vsShip * atk * tranceMul * dt, c.x, c.z, 0.2, g.side, "craft");
      if (c.cd <= 0) { c.cd = 0.5; fx(w, "gun", g.side, c.x, c.z, ts.x + (rand(w) - 0.5) * 30, ts.z + (rand(w) - 0.5) * 30); }
    }
  });
}

const flagshipOf = (w: World, side: Side) => side === "navy" ? flagship(w) : w.ships.find((s) => !s.dead && s.side === side && s.kind !== "station");

function stepTorps(w: World, dt: number) {
  for (const t of w.torps) {
    if (t.dead) continue;
    t.ttl -= dt;
    const s = ship(w, t.target);
    if (!s || t.ttl <= 0) { t.dead = true; continue; }
    const a = dm.atan2(s.z - t.z, s.x - t.x), sp = TORP.speed * w.scale.craft;
    t.vx += (dm.cos(a) * sp - t.vx) * Math.min(1, dt * 2.5);
    t.vz += (dm.sin(a) * sp - t.vz) * Math.min(1, dt * 2.5);
    const ox = t.x, oz = t.z;
    t.x += t.vx * dt; t.z += t.vz * dt;
    // Along the whole tick's flight, so a fast one can't skip past a small hull.
    if (segDist(ox, oz, t.x, t.z, s.x, s.z) < HULL[s.kind].r * 0.8) {
      t.dead = true; w.stats.torpsHit++;
      hitShip(w, s, TORP.dmg, t.x - t.vx, t.z - t.vz, TORP.bypass, t.side, "torps");
      fx(w, "torphit", t.side, t.x, t.z);
    }
  }
  w.torps = w.torps.filter((t) => !t.dead);
}

/** A play's waiting arms: once every wing of a group is at its waypoint they all go at once (a pincer lands both
 *  arms together). A group whose other arm is lost or stuck goes anyway after `GATHER` s (as many more as a crossing takes on the big map): long enough for bombers to
 *  get round to a stern from across the table. */
export function releaseGroups(w: World) {
  const groups = new Map<number, Wing[]>();
  for (const g of w.wings) if (g.group && g.waypoint && alive(g).length && g.state === "out") groups.set(g.group, [...(groups.get(g.group) ?? []), g]);
  for (const [, gs] of groups) {
    const ready = gs.every((g) => dist2(g, g.waypoint!) < 3600 * w.scale.craft ** 2) || w.t - Math.min(...gs.map((g) => g.groupAt)) > GATHER * (w.scale.spread / w.scale.craft);
    if (!ready) continue;
    for (const g of gs) { g.waypoint = null; g.staged = true; }
    const lead = gs[0];
    if (gs.length > 1 || lead.approach !== "direct") say(w, lead.side, lead.name, lead.side === "navy" ? "In position. Going in, all together!" : "Now, from every side!");
  }
  // A feint's held strike takes its approach waypoint when it breaks cover.
  for (const g of w.wings) {
    if (g.later && w.t >= g.later.at && g.later.order.k === "attack") {
      const t = ship(w, g.later.order.target);
      g.push = g.later.push; g.order = g.later.order; g.approach = g.later.approach; g.later = null;
      say(w, g.side, g.name, g.side === "navy" ? "Breaking cover, going in." : "Now! Hit them now!");
      if (t) { const wp = approachPoint(w, g, t, g.approach); g.waypoint = wp; g.staged = !wp; g.groupAt = w.t; }
    }
  }
}

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

// ---------------------------------------------------------------- the clock

export type Brain = (w: World) => void;

/** One fixed tick of the battle. `brains` are the captains and admirals that think this tick (AI, subordinates). */
export function step(w: World, brains: Brain[] = []) {
  if (w.outcome) return;
  const dt = DT;
  w.t = Math.round((w.t + dt) * 1000) / 1000;
  w.focus = Math.min(100, w.focus + 1.2 * dt);
  for (const b of brains) b(w);
  stepTenders(w, dt);
  yards(w, dt);
  releaseGroups(w);
  for (const wave of w.waves) if (!wave.done && w.t >= wave.at) arrive(w, wave);
  for (const s of w.ships) if (!s.dead) { moveShip(w, s, dt); shipGuns(w, s, dt); }
  for (const s of w.ships) if (!s.dead && s.core) stepCore(w, s, dt);
  for (const g of w.wings) stepWing(w, g, dt);
  stepTorps(w, dt);
  if (w.boarders.length) stepBoarding(w, dt);
  stepSappers(w, dt);
  judge(w);
}

/** What the interdictor's well does to a wave it drags out of hyperspace short: `tear` of each hull ripped away,
 *  `stun` seconds dazed (no guns, no hangar), shields down. */
/** Guns no one on the receiving end can see: `dmg` times the volley, `bypass` of it past the shields. */
export const DARK = { dmg: 1.75, bypass: 0.6 };

export const WARDEN = { tear: 0.3, stun: 18 };

/** Reinforcements out of the hyperspace lane. With a navy hull sitting on the lane's mouth, its gravity well drags
 *  them out early, right on top of it, torn, shields down and dazed, and their hangars launch only once they come
 *  round; otherwise they drop in behind your flagship. */
function arrive(w: World, wave: Wave) {
  wave.done = true;
  const warden = w.ships.find((s) => !s.dead && s.side === "navy" && dist(s.x, s.z, w.lane.x, w.lane.z) < 320 * w.scale.spread);
  const fl = flagship(w);
  // In the theater they come out of the lane itself and make for the nearest strongpoint the Liberation holds.
  const at = warden || w.field ? { x: w.lane.x, z: w.lane.z } : fl ? { x: fl.x - dm.cos(fl.a) * 900 * w.scale.spread, z: fl.z - dm.sin(fl.a) * 900 * w.scale.spread } : w.lane;
  const hold = w.field?.points.filter((p) => p.owner === "rim").sort((a, b) => dist(a.x, a.z, at.x, at.z) - dist(b.x, b.z, at.x, at.z))[0];
  const toward = hold ? dm.atan2(hold.z - at.z, hold.x - at.x) : fl ? dm.atan2(fl.z - at.z, fl.x - at.x) : 0;
  wave.ships.forEach((spec, i) => {
    const s = addShip(w, "rim", spec.kind, `${rimShipName(w)}`, at.x + (i - (wave.ships.length - 1) / 2) * 160 * dm.cos(toward + Math.PI / 2), at.z + (i - (wave.ships.length - 1) / 2) * 160 * dm.sin(toward + Math.PI / 2), toward, true);
    if (w.field) { const p = hold ?? w.planet; s.post = { x: p.x + (i - 0.5) * 260, z: p.z + 200 }; s.order = { k: "move", x: s.post.x, z: s.post.z }; }
    else s.order = fl ? { k: "engage", target: fl.id, broadside: false } : { k: "hold" };
    if (warden) { s.shield = 0; s.hull -= s.hullMax * WARDEN.tear; s.stunUntil = w.t + WARDEN.stun * (w.scale.spread / w.scale.craft); }
    fx(w, "jump", "rim", s.x, s.z, s.x - dm.cos(toward) * 600, s.z - dm.sin(toward) * 600);
    spec.wings.forEach((role, j) => addWing(w, s, role, nextCall(w, "rim"), role === "bomber" ? 4 : 5, (warden ? s.stunUntil : w.t) + 4 + j * 3));
  });
  say(w, "navy", "Sensors", warden ? `Lumidian ships ripped out of hyperspace on top of the ${warden.name}! Shields down, hit them now.` : w.field ? "Hyperspace wake at the lane: Lumidian reinforcements, heading in." : "Lumidian ships out of hyperspace behind us!");
}

const RIM_SHIPS = ["Defiance", "Long Night", "Hearthfire", "Free Wind", "Last Harvest", "Unbowed", "Kindred", "Tallowmere", "Stonebreak", "Open Hand"];
export function rimShipName(w: World) { return RIM_SHIPS[w.ships.filter((s) => s.side === "rim").length % RIM_SHIPS.length]; }

export function nextCall(w: World, side: Side) {
  const calls = WING_CALLS[side];
  const n = w.wings.filter((g) => g.side === side).length;
  return calls[n % calls.length] + (n >= calls.length ? ` ${Math.floor(n / calls.length) + 1}` : "");
}

function judge(w: World) {
  const fl = flagship(w);
  if (!fl) { w.outcome = "loss"; w.why = "Your flagship is gone."; return; }
  const e = w.goal?.escort;
  if (e) {
    const s = w.ships.find((o) => o.id === e.ship)!;
    if (s.dead) { w.outcome = "loss"; w.why = `The ${s.name} is lost.`; return; }
    if (dist(s.x, s.z, e.x, e.z) < e.r) { w.outcome = "win"; w.why = e.why; return; }
  }
  if (w.planet.base <= 0) { w.outcome = "win"; w.why = `The Liberation base on ${w.planet.name} burns.`; return; }
  const rimLeft = w.ships.some((s) => !s.dead && s.side === "rim" && s.kind !== "tender") || w.waves.some((v) => !v.done);
  const away = w.ships.find((s) => s.core?.jumped);
  if (away && w.goal) { w.outcome = "loss"; w.why = w.goal.why; return; }
  // The hunt: their quarry away is the hunt lost, whatever else of theirs is left.
  if (away && w.hunt) { w.outcome = "loss"; w.why = `The ${away.name} jumped clear: they held you off long enough.`; return; }
  if (!rimLeft) { w.outcome = away ? "draw" : "win"; w.why = away ? `The ${away.name} jumped clear. Nothing else of theirs is left.` : w.goal?.cleared ?? `Every Lumidian hull over ${w.planet.name} is broken. The base is yours to take.`; return; }
  if (w.t >= w.limit) {
    if (w.goal) { w.outcome = w.goal.onTime; w.why = w.goal.why; }
    else { w.outcome = "draw"; w.why = "Time: the Liberation holds on long enough to evacuate."; }
  }
}

/** Spend focus on a power. Returns whether it took. */
export function usePower(w: World, p: Power): boolean {
  const cost = FOCUS[p];
  if (w.focus < cost || w.outcome) return false;
  w.focus -= cost;
  if (p === "foresight") { w.foresightUntil = w.t + FOCUS.foresightS; say(w, "navy", "You", "I see what they mean to do."); }
  else if (p === "trance") { w.tranceUntil = w.t + FOCUS.tranceS; say(w, "navy", "You", "Every pilot, with me. Feel the battle."); }
  else { w.voiceUntil = w.t + FOCUS.voiceS; say(w, "navy", "You", "All wings, hear me. Move when I say."); }
  return true;
}
