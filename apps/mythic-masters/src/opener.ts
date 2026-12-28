// How the page's bot opens a round and changes it up, wrapped round bot.ts (which stays the tuner's, bit for bit with
// its Rust twin: none of this is in there). A person needs a beat to see the bell, so no opening swings before REACT:
// most rounds the bot takes that beat and comes in ("read"), some it shells up and circles first ("guard"), and now and
// then it crosses the ring at the bell and leaps in with a flying knee ("knee"). Through the fight it sometimes covers up
// after a hit, or for a spell when you are close, so its guard isn't something you only see once. The sim can't walk a
// guard (only a free body steers), so a guard held for a whole spell plants it facing you: #6304 round 14 judges saw the
// two stand and stare after a hit. A spell after a hit or up close is a guard beat, then a step round you, and again.
import { mulberry32 } from "@rustybuns/util";
import { atan2, cos, hypot, sin } from "./dmath.ts";
import type { Bot } from "./bot.ts";
import { ARENA, IDLE, type Fighter, type Input, type Match, sweep } from "./sim.ts";

export type Opening = "read" | "guard" | "knee";
/** The share of rounds each opening is picked for. */
export const OPENINGS: Record<Opening, number> = { read: 0.5, guard: 0.3, knee: 0.2 };
/** Ticks (60 Hz) the bot stands at the bell before it does anything: a person's reaction to a start, 0.25 to 0.55 s. */
export const REACT = { min: 15, max: 33 } as const;
/** How long a guard spell lasts (ticks), and the chances of one: right after taking a hit, or each tick you're close. */
export const COVER = { min: 40, max: 100, afterHit: 0.25, close: 0.004, closeM: 6 } as const;
/** Cover after a hit or up close (#6304 round 14): `guard` ticks with the guard up, then `step` ticks circling out round
 * you with it down, over and over until the spell ends. Feel is taste, so three strengths; `?feel=a|b|c` on the page. */
export const FEEL = { a: { guard: 24, step: 12 }, b: { guard: 14, step: 20 }, c: { guard: 8, step: 30 } } as const;
export type Feel = keyof typeof FEEL;
export const FEELS = Object.keys(FEEL) as Feel[];
export const DEFAULT_FEEL: Feel = "b"; // #6973: the owner picked b (a judge had ranked c, b, a in #6304 round 14)
/** A flying knee that hasn't landed by now is called off and the round goes on as usual. */
const KNEE_TICKS = 150;

export function opening(rnd: () => number): Opening {
  const r = rnd();
  return r < OPENINGS.read ? "read" : r < OPENINGS.read + OPENINGS.guard ? "guard" : "knee";
}

/** `inner` with a human start and a guard it sometimes keeps up. `plan` forces the opening (a harness, the tests). */
export function temper(inner: Bot, side: 0 | 1, seed: number, plan?: Opening, feel: Feel = DEFAULT_FEEL): Bot {
  const rnd = mulberry32(seed ^ 0x5eed);
  const open = plan ?? opening(rnd);
  const wait = REACT.min + Math.floor(rnd() * (REACT.max - REACT.min + 1));
  let cover = open === "guard" ? spell(rnd) : 0, hp = -1, flip = false, beat = 0, stepping = false, way = 1;
  const knee = open === "knee" ? { t: 0, thrown: false } : null;
  const tempered: Bot & { opening?: Opening } = (m) => {
    const me = m.f[side], o = m.f[side ? 0 : 1];
    const hit = hp >= 0 && me.hp < hp - 0.5;
    hp = me.hp;
    if (m.tick < wait) return IDLE;
    if (knee && knee.t >= 0) {
      const i = flyingKnee(me, o, knee);
      if (i) return i;
      knee.t = -1;
    }
    if (cover <= 0 && me.state !== "stun" && me.onGround) {
      const near = hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) < COVER.closeM;
      if ((hit && rnd() < COVER.afterHit) || (near && rnd() < COVER.close)) { cover = spell(rnd); stepping = true; beat = 0; way = rnd() < 0.5 ? 1 : -1; }
    }
    // Something it can't guard (off the ring, hanging, out of stamina): let the bot handle it.
    if (cover > 0 && me.onGround && !me.exhausted && me.state !== "ledge") {
      cover--; flip = !flip;
      const { guard, step } = FEEL[feel], k = beat++ % (guard + step);
      if (!stepping || k < guard || me.state === "stun") return shell(me, o, flip);
      const i = circle(me, o, way);
      way = i.way;
      return i.input;
    }
    cover = 0; stepping = false;
    return inner(m);
  };
  tempered.opening = open;
  return tempered;
}

/** How much a foe holds back (0 to 1) while you learn, by the keepers you have beaten in the first region: the first three
 *  fights ease off, and from then on nobody is kind. scripts/first-fights.ts measures what it does. */
export const KIND = [1, 0.85, 0.65] as const;
/** How much every rival's team in the first region holds back, however many keepers you have beaten: three fights in a row
 *  with no rest between is harder than any keeper. A beginner three levels over the bus crew still lost to them nine times
 *  in ten, so it is this and not their level that makes it fair. scripts/rival-fights.ts measures it. */
export const RIVAL_KIND = 0.6;
/** The factions' people there hold back less: they bring one or two creatures, not three, and at RIVAL_KIND a sensible
 *  beginner won their two-creature story fights nine times in ten or more (#8544). */
export const FACTION_KIND = 0.35;
/** How far this fight's foe holds back: only in the first region. A keeper or an ordinary wild one on its road, less with
 *  each keeper `beaten` there; a rival's team, by RIVAL_KIND, or FACTION_KIND if it is a `faction`'s. A lair's
 *  hunt, the night's stalker and a mythic never do. */
export const kindnessOf = (t: { region: number; kind: string; faction?: string; hunt?: unknown; caught?: unknown }, beaten: number): number =>
  t.region !== 1 || t.hunt || t.caught ? 0 : t.kind === "rival" ? (t.faction ? FACTION_KIND : RIVAL_KIND) : t.kind === "keeper" || t.kind === "wild" ? KIND[beaten] ?? 0 : 0;
/** Ticks a kind foe's mind is made up for: stand off, or come on. */
const MIND = 36;
/** The share of its pace it walks at while it stands off. */
const DAWDLE = 0.3;
/** Against one of yours with under half its pace (the hodag), how much of that sideways walk goes toward you. A walk with half
 *  or less keeps its gap (sim ORBIT), so it slid back as fast as the hodag came on, and the first fight ran out the clock. */
const NEARER = 0.6;
/** `inner`, holding back by `kind`: it stands off and circles for some of the time, it lets you up after it has hit you, and
 *  its guard is down oftener. It hits as hard as ever, so what you learn is still true later. */
export function goEasy(inner: Bot, side: 0 | 1, seed: number, kind: number): Bot {
  if (kind <= 0) return inner;
  const rnd = mulberry32(seed ^ 0xea57);
  let hp = -1, rest = 0, off = false, open = false, way = 1;
  return (m) => {
    const me = m.f[side], o = m.f[side ? 0 : 1], said = inner(m);
    if (hp >= 0 && o.hp < hp - 0.5) rest = Math.round((30 + 90 * rnd()) * kind);
    hp = o.hp;
    if (m.tick % MIND === 0) { off = rnd() < kind * 0.9; open = rnd() < kind; }
    if (rest > 0) rest--;
    // what it has begun it finishes, and it always saves itself from a fall
    if (me.state !== "free" && me.state !== "guard" || !me.onGround || hypot(me.pos.x, me.pos.z) > ARENA.radius - 4) return said;
    if (rest <= 0 && !off) return open ? { ...said, guard: false } : said;
    // it dawdles round you and doesn't back away: the slowest of yours can walk up to it
    const i = circle(me, o, way), dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1; way = i.way;
    const round = (i.input.mz * dx - i.input.mx * dz) / d, slow = o.b.topSpeed < me.b.topSpeed / 2;
    const near = Math.max((i.input.mx * dx + i.input.mz * dz) / d, slow ? Math.abs(round) * NEARER : 0);
    return { ...i.input, mx: ((dx / d) * near - (dz / d) * round) * DAWDLE, mz: ((dz / d) * near + (dx / d) * round) * DAWDLE };
  };
}

/** A press of attack is good for this many ticks while you are still running at them. */
const WAITS = 40;
/** Your own hand in a kind fight: attack pressed while you run at a foe out of reach waits until you are in reach. A swing
 *  plants you, so someone who mashes swung 140 times at the air, arrived 7 times and was worn out for nine tenths of the
 *  fight. Pressed standing still, or going any other way, it swings at once as it always does. */
export function closeIn(): (m: Match, i: Input) => Input {
  let waits = 0;
  return (m, i) => {
    const me = m.f[0], o = m.f[1], dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1;
    const running = me.onGround && (me.state === "free" || me.state === "guard") && (i.mx * dx + i.mz * dz) / d > 0.5;
    if (!running) { waits = 0; return i; }
    if (d > sweep(me, o, "light").reach - 0.15) { waits = i.light ? WAITS : Math.max(0, waits - 1); return { ...i, light: false }; }
    if (waits > 0 && !i.light) { waits = 0; return { ...i, light: true }; }
    waits = 0;
    return i;
  };
}

const spell = (rnd: () => number) => COVER.min + Math.floor(rnd() * (COVER.max - COVER.min));

/** Guard up, facing them, side-stepping round them a little and backing off the edge. */
function shell(me: Fighter, o: Fighter, flip: boolean): Input {
  const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1;
  const r = hypot(me.pos.x, me.pos.z), inward = r > ARENA.radius - 4 ? 0.6 : 0;
  const s = flip ? 0.35 : 0.25;
  return { ...IDLE, guard: true, mx: (-dz / d) * s - (me.pos.x / (r || 1)) * inward, mz: (dx / d) * s - (me.pos.z / (r || 1)) * inward };
}

/** Guard down, walking round them at arm's length and a bit (in if they're far, out if they're on top of us), turning back at the edge. */
function circle(me: Fighter, o: Fighter, way: number): { input: Input; way: number } {
  const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1, reach = me.b.radius + o.b.radius + 1;
  const rad = d < reach + 1 ? -0.5 : d > reach + 3 ? 0.4 : 0;
  if (hypot(me.pos.x - (dz / d) * way * 3, me.pos.z + (dx / d) * way * 3) > ARENA.radius - 2) way = -way;
  const vx = (-dz / d) * way + (dx / d) * rad, vz = (dx / d) * way + (dz / d) * rad, n = hypot(vx, vz) || 1;
  return { input: { ...IDLE, mx: (vx / n) * 0.9, mz: (vz / n) * 0.9 }, way };
}

/** The next tick of a flying knee: dash across, run in, leap, and a heavy on the way in. Null once it's thrown and
 *  landed, or called off. */
function flyingKnee(me: Fighter, o: Fighter, k: { t: number; thrown: boolean }): Input | null {
  const t = k.t++;
  if (t > KNEE_TICKS || me.state === "stun" || me.state === "ledge") return null;
  if (k.thrown) return me.state === "attack" || !me.onGround ? IDLE : null;
  const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1;
  const a = atan2(dz, dx), toward = { mx: cos(a), mz: sin(a) }, reach = me.b.radius + o.b.radius;
  if (!me.onGround) {
    // In the air: the knee comes on the way in, a press then let go.
    if (me.state === "attack") { k.thrown = true; return IDLE; }
    return { ...IDLE, ...toward, heavy: !me.prev.heavy };
  }
  if (d < reach + 3.2) return { ...IDLE, ...toward, up: true }; // the leap
  if (t < 2 && d > 7 && me.stamina >= me.b.dashCost) return { ...IDLE, ...toward, dash: t === 0 };
  return { ...IDLE, ...toward };
}
