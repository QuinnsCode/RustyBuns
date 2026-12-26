// The frame lab (#8229): what every creature's every move does, measured by playing it, not read off the formulas.
//
//   bun scripts/frames.ts                 every creature: its body against the model drawn, and one line a move
//   bun scripts/frames.ts hodag yeti      just those
//   bun scripts/frames.ts --odd           only what breaks a rule (RULES below): the list to fix. Exits 1 if there is any
//   bun scripts/frames.ts --json          the rows as JSON
//   bun scripts/frames.ts --circle        the attack circle: a held strong, a held big and a jab against each other
//   bun scripts/frames.ts --fights        what the bots do with it over 160 fights: each thing a fight, and what a perfect
//                                         dodge or guard pays (how often its owner lands the next clean blow)
//   bun scripts/frames.ts --shapes        measure the models into src/shape.json (after a beast is rebuilt)
//
// A row: startup, active and recovery frames; what it is through the wind-up (sim `poise`); the frames whoever swung is
// ahead (+) or behind (-) after it lands clean, and after it is guarded; the farthest it lands (metres between middles,
// and past both bodies' edges); and how far the drawn body still is from the one it struck.
// `?a=<id>&b=<id>&lab=1` draws the same boxes over a real fight (src/lab.ts).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clamp } from "@rustybuns/util";
import { check } from "@rustybuns/util/guard";
import { f32 } from "@rustybuns/rig";
import { BeastRig } from "../src/beasts.ts";
import { body, creature, fitBox, ROSTER, SLOTS, type Creature, type Slot } from "../src/roster.ts";
import { bot } from "../src/bot.ts";
import { frames, held, IDLE, newMatch, poise, RISE, step, type Input, type Match } from "../src/sim.ts";
import { help } from "../../../scripts/help.ts";

const MODELS = join(import.meta.dir, "../public/models");
/** The one everything is swung at: a middling body, so rows compare. */
const DUMMY = creature("wampus-cat");
const BUTTON: Record<Slot, Partial<Input>> = {
  light: { light: true }, heavy: { heavy: true }, launcher: { heavy: true, up: true }, special: { special: true }, beam: { big: true }, ultimate: { ultimate: true },
};

/** The model as the page stands it (beasts.ts Puppet: fitted to the body's height, or its length to four radii). */
export function drawn(c: Creature) {
  const file = join(MODELS, `${c.id}.rig.json`);
  if (!existsSync(file)) return null;
  const rig = check(BeastRig, JSON.parse(readFileSync(file, "utf8")));
  if (!rig) throw new Error(`${c.id}: its rig sidecar doesn't read`);
  const b = fitBox(c), k = Math.min(b.height / rig.height, (b.radius * 4) / rig.extent), J = f32(rig.joints), height = rig.height * k;
  const span = (axis: 0 | 2) => { let far = 0; for (let j = axis; j < J.length; j += 3) far = Math.max(far, Math.abs(J[j]!)); return far * k; };
  // Its rest pose hangs its arms: a body that stands up strikes from an arm's length out, not from its chest.
  const front = Math.max(0.4 * height, rig.skin ? rig.skin[0]! * k : Math.max(...rig.tips.map((t) => J[t * 3]! * k)));
  return { height, half: (rig.extent / 2) * k, front, long: rig.skin ? rig.skin[1]! * k : span(0), wide: rig.skin ? rig.skin[2]! * k : span(2) };
}
/** What src/shape.json holds for a creature (roster.ts `shapes`): the drawn body as a fight reads it. A long body is
 * still one round box, as big around as the drawn one is long by wide. */
export function shapeOf(c: Creature): [number, number, number] | null {
  const d = drawn(c), r = fitBox(c).radius;
  if (!d) return null;
  const cm = (x: number) => Math.round(x * 100) / 100;
  return [cm(clamp(d.front, r - 0.15, r + 0.35)), cm(clamp(Math.sqrt(d.long * d.wide) * 1.2, r * 0.6, r * 1.6)), cm(d.height)];
}

/** `c` and the dummy `d` metres apart, facing, both full. */
function pair(c: Creature, d: number, o = DUMMY): Match {
  const m = newMatch(c, o), [a, b] = m.f;
  a.pos.x = -d / 2; b.pos.x = d / 2; a.energy = b.energy = 100;
  return m;
}
/** Plays `slot` once at a dummy `d` away and `dy` up; `guard` has it guarding (from well before). */
function swing(c: Creature, slot: Slot, d: number, { guard = false, dy = 0 } = {}) {
  const m = pair(c, d), [a, b] = m.f, foe: Input = { ...IDLE, guard };
  for (let k = 0; k < 20; k++) step(m, [IDLE, foe]);
  a.energy = 100;
  let live = 0, hit = 0, free = 0, open = 0, gap = 0;
  for (let t = 1; t <= 240 && !m.over; t++) {
    if (dy) { b.pos.y = dy; b.vel.y = 0; b.onGround = false; }
    step(m, [t <= 1 ? { ...IDLE, ...BUTTON[slot] } : slot === "launcher" && t < 3 ? { ...IDLE, up: true } : IDLE, foe]);
    if (!live && m.events.some((e) => e.kind === "move" && e.by === 0)) live = t;
    if (!hit && m.events.some((e) => e.kind === "hit" && e.on === 1)) { hit = t; gap = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z); }
    if (!free && live && a.state === "free") free = t;
    if (!open && hit && b.state !== "stun") open = t;
    if (free && (!hit || open)) break;
  }
  return { live, hit, free, open, gap };
}
/** The farthest (or highest, `up`) it still lands, to a centimetre. */
function farthest(c: Creature, slot: Slot, up = false): number {
  const near = body(c).radius + DUMMY_R + 0.05, hits = (x: number) => swing(c, slot, up ? near : x, { dy: up ? x : 0 }).hit > 0;
  let lo = up ? 0 : near, hi = up ? 7 : 22;
  if (!hits(lo)) return 0;
  while (hi - lo > 0.02) { const mid = (lo + hi) / 2; if (hits(mid)) lo = mid; else hi = mid; }
  return lo;
}
const DUMMY_R = body(DUMMY).radius, DUMMY_HURT = body(DUMMY).hurt;

export interface MoveRow { slot: Slot; name: string; startup: number; active: number; recovery: number; onHit: number; onGuard: number; reach: number; past: number; high: number; air: number }
export function row(c: Creature, slot: Slot): MoveRow {
  const mv = c.moves.find((x) => x.slot === slot)!, fr = frames(mv, false, body(c).pace), near = body(c).radius + DUMMY_R + 0.3, melee = mv.delivery.shape === "touch";
  const clean = swing(c, slot, near), blocked = swing(c, slot, near, { guard: true }), reach = farthest(c, slot), far = swing(c, slot, reach);
  const front = drawn(c)?.front ?? body(c).radius;
  return {
    slot, name: mv.name, startup: fr.startup, active: fr.active, recovery: fr.recovery,
    onHit: clean.hit ? clean.open - clean.free : NaN, onGuard: blocked.hit ? blocked.open - blocked.free : NaN,
    reach, past: reach - body(c).radius - DUMMY_R, high: melee ? farthest(c, slot, true) : NaN,
    air: melee ? far.gap - DUMMY_HURT - front : NaN,
  };
}

/** What a row or a body may not be. `slide` is how far the page may slide a drawn body into its blow (m). */
export const RULES = { taller: 0.15, round: 1.4, slide: 1, useless: -30, safe: 0 } as const;
export function odd(c: Creature, rows: MoveRow[]): string[] {
  const b = body(c), d = drawn(c), out: string[] = [];
  if (d && Math.abs(b.height - d.height) > RULES.taller * d.height) out.push(`box ${b.height.toFixed(2)} m tall, drawn ${d.height.toFixed(2)}`);
  const round = d ? Math.sqrt(d.long * d.wide) : 0;
  if (d && (b.hurt > round * RULES.round + 0.42 || b.hurt < round / RULES.round)) out.push(`box ${b.hurt.toFixed(2)} m round, drawn ${d.long.toFixed(2)} long by ${d.wide.toFixed(2)} wide`);
  for (const r of rows) {
    if (r.air > RULES.slide) out.push(`${r.slot}: lands ${r.air.toFixed(2)} m from the drawn body`);
    if (r.high > b.height + RISE + 0.1) out.push(`${r.slot}: lands ${r.high.toFixed(1)} m up from a ${b.height.toFixed(1)} m body`);
    if (r.high > 0 && r.onGuard > RULES.safe) out.push(`${r.slot}: ${r.onGuard} on guard, nobody can punish it`);
    if (r.onHit < RULES.useless) out.push(`${r.slot}: ${r.onHit} on a clean hit, worse than not swinging`);
  }
  return out;
}

/** What happens in bot fights: counts a fight, and how often a perfect dodge or guard is cashed in within a second. */
export function fights(count = 160) {
  const out = { hits: 0, guarded: 0, dodges: 0, guards: 0, paid: 0, walked: 0, stopped: 0, caught: 0, broken: 0, seconds: 0 }, len = ROSTER.length;
  for (let k = 0; k < count; k++) {
    const a = (k * 7) % len, b = (k * 13 + 5) % len, m = newMatch(ROSTER[a]!, ROSTER[b === a ? (b + 1) % len : b]!), bots = [bot(0, k + 1), bot(1, k * 7 + 8)];
    let owed: { who: number; until: number } | null = null;
    while (!m.over) {
      const was = m.f.map((f) => ({ poise: poise(f), held: held(f), ate: f.act?.ate ?? 0, guard: f.state === "guard" }));
      step(m, bots.map((x) => x(m)));
      for (const e of m.events) {
        if (e.kind === "perfect") { out[e.how === "dodge" ? "dodges" : "guards"]++; owed = { who: e.who, until: m.tick + 60 }; }
        if (e.kind !== "hit") continue;
        const w = was[e.on]!;
        if (e.guarded) { out.guarded++; continue; }
        out.hits++;
        if ((m.f[e.on]!.act?.ate ?? 0) > w.ate) out.walked++;
        else if (e.slot === "light" && w.poise === "open") out.stopped++;
        if (w.held > 0 && !((m.f[e.on]!.act?.ate ?? 0) > w.ate)) out.caught++;
        if (owed && e.by === owed.who && m.tick <= owed.until) { out.paid++; owed = null; }
      }
      m.f.forEach((f, i) => { if (was[i]!.guard && f.state === "stun" && f.stun === 50) out.broken++; });
    }
    out.seconds += m.tick / 60;
  }
  const perfect = out.dodges + out.guards;
  return { ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +(v / count).toFixed(2)])), pays: +(out.paid / Math.max(1, perfect)).toFixed(2) };
}

/** The circle, played out by creature `c` against itself: who lands first. A held big against a jab, a held strong
 * against a jab, a held big against a held strong. True where the one that should win does. Two kinds sit out one leg:
 * a big that pours at once is never held, and a shadow jab goes through armour (its field's own edge, "dread"). */
export function circle(c: Creature) {
  const burst = c.moves.find((x) => x.slot === "beam")!.delivery.shape === "blast"; // thrown from further off: it catches its thrower too
  const holds = c.moves.find((x) => x.slot === "beam")!.tempo.kind === "charge", dread = c.moves.find((x) => x.slot === "light")!.field === "shadow";
  const play = (a: (t: number) => Partial<Input>, b: (t: number) => Partial<Input>, gap: number) => {
    const m = newMatch(c, c), [f, o] = m.f;
    f.pos.x = -gap / 2; o.pos.x = gap / 2; f.energy = o.energy = 100;
    for (let t = 0; t < 200 && !m.over; t++) {
      step(m, [{ ...IDLE, ...a(t) }, { ...IDLE, ...b(t) }]);
      if (f.state === "stun") return "b";
      if (o.state === "stun") return "a";
    }
    return "neither";
  };
  const near = 2 * body(c).radius + 0.05, wound = frames(c.moves.find((x) => x.slot === "heavy")!, false, body(c).pace).startup;
  const jab = (at: number) => (t: number) => ({ light: t === at });
  return {
    jabBeatsHeldBig: !holds || play(jab(4), (t) => ({ big: t < 90 }), near) === "a",
    heldStrongBeatsJab: dread || play((t) => ({ heavy: t < wound + 10 }), jab(wound - 6), near) === "a",
    heldBigBeatsHeldStrong: play((t) => ({ big: t < 34 }), (t) => ({ heavy: t < 90 }), near + (burst ? 3.5 : 2.2)) === "a",
  };
}

const n = (x: number, w: number, sign = false) => (Number.isNaN(x) ? "-" : (sign && x > 0 ? "+" : "") + (Number.isInteger(x) ? x : x.toFixed(2))).padStart(w);
if (import.meta.main) {
  help(import.meta.path);
  if (process.argv.includes("--shapes")) {
    const got = ROSTER.flatMap((c) => { const s = shapeOf(c); return s ? [`"${c.id}": ${JSON.stringify(s)}`] : []; });
    writeFileSync(join(import.meta.dir, "../src/shape.json"), `{\n  ${got.join(",\n  ")}\n}\n`);
    console.log(`src/shape.json: ${got.length} bodies`);
    process.exit(0);
  }
  if (process.argv.includes("--circle")) {
    const all = ROSTER.map((c) => ({ id: c.id, ...circle(c) }));
    for (const k of ["jabBeatsHeldBig", "heldStrongBeatsJab", "heldBigBeatsHeldStrong"] as const) {
      const not = all.flatMap((r) => (r[k] ? [] : [r.id]));
      console.log(`${k}: ${all.length - not.length} of ${all.length}${not.length ? `, not ${not.join(", ")}` : ""}`);
    }
    process.exit(0);
  }
  if (process.argv.includes("--fights")) { console.log("a fight:", fights()); process.exit(0); }
  const args = process.argv.slice(2), ids = args.filter((a) => !a.startsWith("--")), t0 = performance.now();
  const cs = ids.length ? ids.map((id) => { const c = ROSTER.find((x) => x.id === id); if (!c) throw new Error(`no creature ${id}`); return c; }) : ROSTER;
  const all = cs.map((c) => { const rows = SLOTS.map((s) => row(c, s)); return { c, rows, odd: odd(c, rows) }; });
  if (args.includes("--json")) console.log(JSON.stringify(all.map(({ c, rows, odd }) => ({ id: c.id, body: body(c), drawn: drawn(c), rows, odd }))));
  else for (const { c, rows, odd } of all) {
    if (args.includes("--odd") && !odd.length) continue;
    const b = body(c), d = drawn(c);
    console.log(`\n${c.id}  ${c.archetype}  ${b.mass} kg  box ${b.radius.toFixed(2)} x ${b.height.toFixed(2)} m  drawn ${d ? `${d.half.toFixed(2)} x ${d.height.toFixed(2)}, front ${d.front.toFixed(2)}` : "none"}  dodge ${b.dodge}`);
    if (!args.includes("--odd")) {
      console.log("  move       start live  rest   hit guard  reach  past    up   air");
      for (const r of rows) console.log(`  ${r.slot.padEnd(9)} ${n(r.startup, 6)} ${n(r.active, 4)} ${n(r.recovery, 5)} ${n(r.onHit, 5, true)} ${n(r.onGuard, 5, true)} ${n(r.reach, 6)} ${n(r.past, 5)} ${n(r.high, 5)} ${n(r.air, 5)}  ${r.name}`);
    }
    for (const o of odd) console.log(`  ! ${o}`);
  }
  const bad = all.reduce((s, x) => s + x.odd.length, 0);
  if (!args.includes("--json")) console.log(`\n${all.length} creatures, ${all.length * SLOTS.length} moves, ${bad} to fix, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  if (args.includes("--odd") && bad) process.exitCode = 1;
}
