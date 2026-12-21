// The roster: the 76 creatures in creatures.ts with their moves, and the body each creature's numbers give it.
// Every creature is born knowing its fields' moves (shared with every creature of that field) and its own
// signature; it can be taught its fields' neighbours' moves too. In versus everyone knows their whole kit,
// so the fighters are balanced picks; a harness (`teach`) can put any creature in any state it could learn.
import { clamp } from "@rustybuns/util";
import { arr, num, obj, oneOf, rec, str } from "@rustybuns/util/guard";
import { AKA, ROWS, type Archetype, type Row } from "./creatures.ts";
import { KIN, type Field } from "./fields.ts";
import { DELIVERY, fieldMove, MOVES, SLOTS, tempoOf, type Move, type Slot } from "./moves.ts";
import balance from "./balance.json";
import shape from "./shape.json";

export { SLOTS, type Move, type Slot } from "./moves.ts";
export type { Archetype } from "./creatures.ts";
export const ARCHETYPES = ["skirmisher", "flyer", "tank", "bruiser"] as const satisfies readonly Archetype[];
/** Who a beast sheet (beasts/<id>.json) is: the fields every sheet carries, read by the build (scripts/beasts.ts) and kept
 *  by a generator that rewrites a sheet's body (proposals/set-a/upright/lib.ts). */
export const SHEET_WHO = { id: str(40, { re: /^[a-z0-9-]+$/ }), name: str(40), about: str(1000), archetype: oneOf(ARCHETYPES) };
export const SheetWho = obj(SHEET_WHO);

export interface Stats { vigor: number; might: number; guard: number; focus: number; will: number; speed: number }
export interface Creature {
  id: string; name: string; region: number; archetype: Archetype; fields: Field[];
  /** The other names its legend gives it (creatures.ts AKA); empty when it has one name. */
  aka: string[];
  heightM: number; massKg: number; stats: Stats;
  /** The six it fights with, one per slot. */
  moves: Move[];
  /** Damage dealt is multiplied by this: the balance knob `bun scripts/tune.ts --fit` sets, so every creature
   * wins about half its fights across the roster whatever its body. Read from balance.json. */
  edge: number;
  /** A flyer that never tires in the air (creatures.ts `soars`). */
  soars?: boolean;
  /** Its health is this many times its body's: a wild one facing a team (journey.ts `outnumbered`, #4411). Unset, 1. */
  hpScale?: number;
  /** A boss many times its size: its height and radius are this many times its body's (giants.ts, a lair's mythic). Unset, 1. */
  giant?: number;
}

/** A creature's signature move, from its legend. */
export const signatureOf = (r: Row): Move => ({
  id: `${r.id}-signature`, slot: "ultimate", name: r.sig.name, field: r.sig.field, ranged: r.sig.ranged, fx: r.sig.fx,
  power: r.sig.power ?? 120, drain: r.sig.drain ?? 0, delivery: DELIVERY[r.sig.fx], tempo: tempoOf("ultimate", r.sig.fx), motion: r.sig.motion,
});
for (const r of ROWS) { const s = signatureOf(r); MOVES[s.id] = s; }

/** Born knowing: light, heavy and launcher from the first field, special and beam from the second (or the
 * first again), and the signature as the ultimate; `knows` swaps in a move from its story. */
function kit(r: Row): Move[] {
  const [a, b = a] = r.fields as [Field, Field?];
  const pick: Record<Slot, string> = {
    light: fieldMove(a, "light"), heavy: fieldMove(a, "heavy"), launcher: fieldMove(a, "launcher"),
    special: fieldMove(b, "special"), beam: fieldMove(b, "beam"), ultimate: `${r.id}-signature`, ...r.knows,
  };
  return SLOTS.map((s) => MOVES[pick[s]]!);
}

const edges = rec(num(0.1, 10), 256)(balance);
/** Each model as it is drawn (`bun scripts/frames.ts --shapes` measures it): how far its strike starts in front of its
 * middle, the round body a blow has to touch, and how tall it stands, all in metres. */
const shapes = rec(arr(num(0.1, 4), 3, { min: 3 }), 256)(shape);

/** Every fighter spends the same stat budget: a row's stats are its shape, scaled to add up to this. */
export const BUDGET = 480;

export const ROSTER: Creature[] = ROWS.map((r) => {
  const k = BUDGET / r.stats.reduce((a, b) => a + b, 0), s = r.stats.map((v) => Math.round(v * k));
  return {
    id: r.id, name: r.name, region: r.region, archetype: r.archetype, fields: r.fields, aka: AKA[r.id] ?? [], heightM: r.heightM, massKg: r.massKg,
    stats: { vigor: s[0]!, might: s[1]!, guard: s[2]!, focus: s[3]!, will: s[4]!, speed: s[5]! },
    moves: kit(r), edge: edges[r.id] ?? 1, soars: r.soars,
  };
});
export const creature = (id: string) => ROSTER.find((c) => c.id === id) ?? ROSTER[0]!;

const isSignature = (m: Move) => m.id.endsWith("-signature");

/** What a creature can know: `born` (its fields' moves, its signature, and any move its story gave it) and
 * `taught` (its fields' neighbours' moves, and the signatures of creatures with its first field and archetype). */
export function learnset(c: Creature): { born: Move[]; taught: Move[] } {
  const all = Object.values(MOVES);
  const born = all.filter((m) => (c.fields.includes(m.field) && !isSignature(m)) || m.id === `${c.id}-signature` || c.moves.includes(m));
  const kin = new Set(c.fields.flatMap((f) => KIN[f]).filter((f) => !c.fields.includes(f)));
  const cousins = new Set(ROSTER.flatMap((o) => o.id !== c.id && o.archetype === c.archetype && o.fields[0] === c.fields[0] ? [`${o.id}-signature`] : []));
  const taught = all.filter((m) => !born.includes(m) && ((kin.has(m.field) && !isSignature(m)) || cousins.has(m.id)));
  return { born, taught };
}

/** The creature knowing `moveId` in that move's slot, or null when it couldn't learn it. */
export function teach(c: Creature, moveId: string): Creature | null {
  const { born, taught } = learnset(c), m = [...born, ...taught].find((x) => x.id === moveId);
  return m ? { ...c, moves: c.moves.map((x) => (x.slot === m.slot ? m : x)) } : null;
}

export type Air = "hop" | "flight";

/** What the body does in the arena, every number from the creature's size and stats:
 * - mass (the legend's, squashed by `fightMass`): knockback taken, armour, jump height, dash cost;
 * - speed: top speed, and with mass, acceleration and turning (a quick heavy still turns wide) and the dodge;
 * - vigor: health and stamina; guard: health and armour; might, focus and will: damage dealt and taken (sim.ts). */
export interface Body {
  mass: number;          // kg the fight feels
  radius: number;        // m, the ground it stands on: how close two bodies get
  front: number;         // m, how far in front of its middle its claws, head or fists are: what a swing reaches from
  hurt: number;          // m, the hurtbox: the drawn body a blow has to touch
  height: number;        // m, as drawn
  topSpeed: number;      // m/s on the ground
  accel: number;         // m/s²
  turnRate: number;      // rad/s, the fastest it spins
  spinUp: number;        // rad/s²: how quickly a turn builds and winds down (big bodies carry their spin)
  lateral: number;       // 0-1: share of top speed it can move sideways round an opponent (forward and back are full)
  jump: number;          // m/s straight up
  air: Air;
  stamina: number;       // seconds of sprinting from full
  lift: number;          // stamina a second of flight spends: heavy wings tire sooner (0 for one that soars)
  hp: number;
  armour: number;        // 0-1: how much of a light hit's stagger it shrugs off mid-attack
  dashCost: number;      // stamina per dash
  pace: number;          // times every wind-up and recovery: under 1 for the light, over 1 for the heavy
  dodge: number;         // frames a dash can't be hit: long for the light and quick, a blink for the heavy
  getup: number;         // frames it can't be hit as it gets up from a big blow, the same way round
}

/** The mass the fight feels: the legend's, squashed toward 60 kg so a 4 kg hare and a tonne of lake monster
 * are both fighters (4 → 27, 60 → 60, 1000 → 140). */
export const fightMass = (kg: number) => Math.round(60 * (kg / 60) ** 0.3 * 10) / 10;

/** The box a model is fitted into (beasts.ts Puppet): as tall as its height says, no longer than four of its radii. */
export function fitBox(c: Creature) {
  return { height: clamp(0.6 + c.heightM * 0.8, 0.8, 2.6), radius: clamp(0.3 + Math.cbrt(fightMass(c.massKg)) * 0.12, 0.35, 1.2) };
}

export function body(c: Creature): Body {
  const { stats } = c, mass = fightMass(c.massKg);
  // Visual size grows with height, but squashed: a 0.4 m hare and a 3 m sauropod both have to fit one arena.
  // A giant (giants.ts) grows past those bounds: its lair is the one ring it has to fit.
  const big = c.giant ?? 1, box = fitBox(c), radius = box.radius * big;
  const [front, hurt, height] = (shapes[c.id] ?? [box.radius, box.radius, box.height]).map((x) => x * big) as [number, number, number];
  const heft = Math.log10(mass + 1);  // 27 kg → 1.45, 60 kg → 1.79, 140 kg → 2.15
  const agile = stats.speed / 80;     // about 0.5 for the slowest to 1.6 for the quickest
  const flight = c.archetype === "flyer";
  // The lighter and quicker the body, the longer it can't be touched; a tank gives some of that up for its armour.
  const dodge = Math.round(clamp(13 - heft * 4.5 + agile * 1.5 + (c.archetype === "skirmisher" ? 1 : c.archetype === "tank" ? -1 : 0), 3, 9));
  return {
    mass, radius, front, hurt, height,
    topSpeed: clamp(3 + stats.speed / 14 - heft, 3, 11),
    accel: clamp((30 * agile ** 1.5) / heft, 12, 60),
    turnRate: clamp(4 * agile ** 2 * (2 / heft) ** 2, 1.6, 14),
    spinUp: clamp(14 * agile * (2 / heft) ** 2, 5, 60),
    // Shifty small things keep most of their pace sideways, a lumbering one less: a gradient, not one cut. A heavy still
    // circles at a walk you can see (#4149 round 6: at 0.12 a tank side-stepped 0.4 m/s and looked stood still).
    lateral: clamp(0.38 + 0.2 * agile * (1.8 / heft), 0.4, 0.7),
    jump: clamp(10 - heft * 1.6, 6, 10),
    air: flight ? "flight" : "hop",
    stamina: clamp(2.5 + stats.vigor / 40 + (flight ? 1 : 0), 3, 8),
    // A 4 kg hare-with-wings stays up about eight seconds, a 900 kg bird under four: everything that flies comes down.
    lift: flight && !c.soars ? clamp((mass / 60) ** 0.6, 0.5, 2) : 0,
    hp: (100 + stats.vigor + stats.guard * 0.5) * (c.hpScale ?? 1),
    armour: clamp((heft - 1) * 0.6, 0, 0.7),
    dashCost: clamp(0.25 * heft, 0.2, 0.6),
    pace: Math.round(clamp(0.3 + heft * 0.39, 0.85, 1.15) * 100) / 100,
    dodge, getup: dodge + 4,
  };
}
