// Evenings (#8425): small stories you can play beside the trail, between two stones. A story is a list of steps; a step is
// a few spots to walk up to, in any order or in the one you were told. A spot can say something, ask something, or be a
// fight. Things stand about as the story goes (a bog floods, a canoe rides on your head) and some stay when it is over.
// The words and the places are data, content/evenings.json (`bun run cms`); which spots are done is the save's
// (`journey.evenings`). No three.js, no DOM: src/evening-desk.ts gives them the floor, road-view.ts draws them.
import { arr, bool, int, num, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { cleared, SECTIONS, sections, type Journey } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { giveInk, PROPS, verge, type Prop, type Spot as Place } from "../road.ts";
import type { Foe } from "../factions/engine.ts";
import { DONE, HUNTS, stageOf } from "./hunts.ts";
import { propsOf } from "./props.ts";
import { byLine, CASS, lineAt, rideAt } from "./shay.ts";
import { TRAILS } from "./trail.ts";
import raw from "../../content/evenings.json";

/** Where: part way `along` the section's path (0 to 1) and `off` metres to one side of it (minus is the other), or
 *  `by` the nearest of the region's own props (world/props.ts), a few steps off its edge. */
const At = obj({ along: num(0, 1), off: num(-90, 90), by: opt(str(24)) });
const Reply = obj({ id: str(16), say: str(60), said: str(300), /** Not this one: they say so, and ask again. */ wrong: opt(bool()) });
const Fight = obj({ id: str(40), /** Levels over the section's own. */ up: int(0, 6), title: opt(str(40)), /** The arena it is in (regions.ts ALL_SKINS), when not the region's. */ at: opt(str(24)), won: str(300), lost: str(300) });
const Spot = obj({
  id: str(16), /** The thing that stands there, by id, when it is one of `things`. */ on: opt(str(16)),
  at: opt(At), prop: opt(oneOf(PROPS)), /** The thing the camera turns to before the page opens, by id. */ look: opt(str(16)), who: str(60), says: arr(str(300), 4, { min: 1 }),
  replies: opt(arr(Reply, 4)), fight: opt(Fight), ink: opt(int(1, 3)),
  /** The Shay carries you to it, this far up its line (shay.ts): 0 at Cass, 1 at the top. You walk up to the train. */ stop: opt(num(0, 1)),
});
const Step = obj({
  id: str(16), /** What to do, under the region's name. */ goal: str(120), spots: arr(Spot, 5, { min: 1 }),
  /** Only in this order; the wrong one undoes the step, and this is said. */ order: opt(str(300)),
  /** Only after dark; before it, this is said. */ night: opt(str(300)), /** What rides over your head meanwhile. */ carry: opt(oneOf(PROPS)),
  /** Said on the way as the train passes this far up the line. */ passing: opt(arr(obj({ at: num(0, 1), line: str(200) }), 3)),
});
/** Stands from step `from` ("start" by default) until step `to`; "end" is once it is over, and no `to` is for good. */
const Thing = obj({ id: str(16), at: At, prop: oneOf(PROPS), name: opt(str(60)), from: opt(str(16)), to: opt(str(16)), spin: opt(num(-2, 2)) });
const Evening = obj({
  id: str(40), n: int(1, 64), k: int(0, SECTIONS - 1), title: str(60), /** A faction's step ("lamplighters.1") or a closed board ("2:6") that comes first. */ needs: opt(str(24)),
  /** The train's driver, who stands at Cass until you ride and in the cab while you do, and what they say when you come back to board again. */
  driver: opt(obj({ who: str(60), says: arr(str(300), 2, { min: 1 }), /** "yes" boards. */ replies: arr(Reply, 2, { min: 2 }) })),
  things: arr(Thing, 16), steps: arr(Step, 8, { min: 3 }), /** The Book, once it is over. */ book: str(300),
  /** Who is still there, and what they say from then on. */ after: obj({ on: str(16), who: str(60), says: arr(str(300), 2, { min: 1 }) }),
});
export type Evening = Of<typeof Evening>;
type Step = Of<typeof Step>;
export type EveningSpot = Of<typeof Spot>;
type Where = Of<typeof At>;
type Log = Pick<Journey, "evenings">;

/** Reads the stories, and refuses one whose step, thing or spot names another that is not there. */
export function readEvenings(json: unknown): Evening[] {
  const list = obj({ evenings: arr(Evening, 32) })(json).evenings;
  for (const e of list) {
    const bad = (why: string) => { throw new Error(`evenings.json: ${e.id}: ${why}`); };
    const steps = new Set(["start", "end", ...e.steps.map((s) => s.id)]), things = new Set(e.things.map((t) => t.id)), spots = e.steps.flatMap((s) => s.spots);
    if (new Set(spots.map((s) => s.id)).size !== spots.length) bad("two spots share an id");
    for (const t of e.things) for (const s of [t.from, t.to]) if (s && !steps.has(s)) bad(`${t.id} waits for a step "${s}"`);
    for (const s of [...spots, e.after]) if (s.on && !things.has(s.on)) bad(`nothing called "${s.on}" stands there`);
    for (const s of spots) {
      if (s.stop !== undefined && !e.driver) bad(`${s.id} is up the line, and nobody drives the train`);
      if (!s.on && !(s.at && s.prop) && s.stop === undefined) bad(`${s.id} is nowhere`);
      if (s.look && !things.has(s.look)) bad(`${s.id} looks at "${s.look}", which is not there`);
      if (e.driver && !e.driver.replies.some((r) => r.id === "yes")) bad("no way to say yes to the driver");
      if (s.replies?.every((r) => r.wrong)) bad(`${s.id} has no right answer`);
    }
  }
  return list;
}
export const EVENINGS = readEvenings(raw);
export const eveningOf = (id: string) => EVENINGS.find((e) => e.id === id);

const places = new Map<string, Place | undefined>();
/** A spot of story e's on the ground, facing the path. */
function place(e: Evening, at: Where): Place | undefined {
  const key = `${e.n}:${e.k}:${at.along}:${at.off}:${at.by ?? ""}`;
  if (!places.has(key)) places.set(key, at.by ? beside(e, at.by) : verge(e.n, e.k, at.along, Math.abs(at.off), [Math.sign(at.off) || 1, -Math.sign(at.off) || -1]));
  return places.get(key);
}
function beside(e: Evening, kind: string): Place | undefined {
  const t = TRAILS.get(e.n), a = t?.stones[Math.max(0, e.k - 1)], b = t?.stones[e.k];
  if (!a || !b) return undefined;
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, d = (p: { x: number; z: number }) => Math.hypot(p.x - mid.x, p.z - mid.z);
  const p = propsOf(e.n).filter((q) => q.kind.id === kind).sort((x, y) => d(x) - d(y))[0];
  if (!p) return undefined;
  const dx = p.from.x - p.x, dz = p.from.z - p.z, l = Math.hypot(dx, dz) || 1, out = Math.max(...p.kind.foot) * p.s + 1.5;
  return { x: p.x + (dx / l) * out, z: p.z + (dz / l) * out, yaw: Math.atan2(dx, dz) };
}
export function spotAt(e: Evening, s: { on?: string; at?: Where; stop?: number }): Place | undefined {
  if (s.stop !== undefined) { const to = lineAt(rideAt(0)); return { ...CASS, yaw: Math.atan2(to.x - CASS.x, to.z - CASS.z) }; }
  const at = s.at ?? e.things.find((t) => t.id === s.on)?.at;
  return at && place(e, at);
}

const doneIn = (j: Log, e: Evening): readonly string[] => j.evenings?.[e.id] ?? [];
/** The step you are on (its index); `steps.length` once the story is over. */
export function stepOf(j: Log, e: Evening): number {
  const did = new Set(doneIn(j, e)), i = e.steps.findIndex((s) => s.spots.some((q) => !did.has(q.id)));
  return i < 0 ? e.steps.length : i;
}
export const begun = (j: Log, e: Evening) => doneIn(j, e).length > 0;
export const over = (j: Log, e: Evening) => stepOf(j, e) === e.steps.length;

/** Has the journey come far enough: its section reached, and what it needs done? */
export function ready(j: Journey, e: Evening): boolean {
  if (cleared(j, e.n) < e.k) return false;
  if (!e.needs) return true;
  const board = /^(\d+):(\d+)$/.exec(e.needs);
  return board ? [...HUNTS.values()].some((h) => h.n === Number(board[1]) && h.k === Number(board[2]) && stageOf(j, h.id) === DONE) : !!j.factions?.done.includes(e.needs);
}

export interface Stood extends Place { id: string; prop: Prop; name: string; sub: string; spin?: number }
/** Everything of region n's stories that stands on the ground now. */
export function standing(j: Journey, n: number): Stood[] {
  return EVENINGS.filter((e) => e.n === n && ready(j, e)).flatMap((e) => {
    const now = stepOf(j, e), step = e.steps[now], did = doneIn(j, e);
    const at = (id: string | undefined, none: number) => (!id ? none : id === "start" ? 0 : id === "end" ? e.steps.length : e.steps.findIndex((s) => s.id === id));
    return [
      ...e.things.filter((t) => now >= at(t.from, 0) && now < at(t.to, Infinity)).map((t) => ({ t, id: t.id, name: t.name ?? "", spin: t.spin })),
      ...(step?.spots ?? []).filter((s) => s.prop).map((s) => ({ t: { at: s.at!, prop: s.prop! }, id: s.id, name: did.includes(s.id) ? "" : s.who, spin: undefined })),
    ].flatMap(({ t, id, name, spin }) => { const p = place(e, t.at); return p ? [{ ...p, id: `${e.id}/${id}`, prop: t.prop, name, sub: "", ...(spin && { spin }) }] : []; });
  });
}

export interface Call { e: Evening; spot?: EveningSpot; x: number; z: number; id: string }
/** Who has something for you in region n: the step's spots not done yet, or, once it is over, whoever stayed. */
export function calls(j: Journey, n: number): Call[] {
  return EVENINGS.filter((e) => e.n === n && ready(j, e)).flatMap((e): Call[] => {
    const step = e.steps[stepOf(j, e)], did = doneIn(j, e);
    if (!step) { const p = spotAt(e, e.after); return p ? [{ e, id: `${e.id}/after`, x: p.x, z: p.z }] : []; }
    return step.spots.filter((s) => !did.includes(s.id)).flatMap((spot) => { const p = spotAt(e, spot); return p ? [{ e, spot, id: `${e.id}/${spot.id}`, x: p.x, z: p.z }] : []; });
  });
}
/** Where to go next in story e: with an order, that is a riddle, so the middle of them all. */
export function goalOf(j: Journey, e: Evening): { line: string; n: number; at: { x: number; z: number } } | null {
  const step = e.steps[stepOf(j, e)], left = calls(j, e.n).filter((c) => c.e === e);
  if (!step || !left.length) return null;
  const all = step.order ? step.spots.flatMap((s) => spotAt(e, s) ?? []) : left.slice(0, 1), n = all.length;
  const did = step.spots.length - left.length;
  return { line: step.spots.length > 1 ? `${step.goal} (${did} of ${step.spots.length})` : step.goal, n: e.n, at: { x: all.reduce((a, p) => a + p.x, 0) / n, z: all.reduce((a, p) => a + p.z, 0) / n } };
}
/** How near its next spot a story you began still has the Book's objective. */
export const GOAL_R = 450;
/** The objective while you are in the middle of a story and near it; null leaves it to the road (src/next.ts). */
export function eveningGoal(j: Journey, me: { x: number; z: number; region: number }) {
  for (const e of EVENINGS) if (e.n === me.region && ready(j, e) && begun(j, e)) {
    const g = goalOf(j, e);
    const stop = e.steps[stepOf(j, e)]?.spots[0]?.stop;
    if (g && stop !== undefined && byLine(me.x, me.z)) g.at = lineAt(rideAt(stop)); // on the train, it is up the line
    if (g && Math.hypot(g.at.x - me.x, g.at.z - me.z) < GOAL_R) return g;
  }
  return null;
}

function finish(j: Journey, e: Evening, s: EveningSpot): number {
  j.evenings = { ...j.evenings, [e.id]: [...doneIn(j, e), s.id] };
  if (s.ink) giveInk(j, s.ink);
  return s.ink ?? 0;
}
export type Heard = { how: "early" | "wrong"; said: string[] } | { how: "ask" | "done"; said: string[]; ink: number } | { how: "fight"; said: string[]; team: Foe[] };
/** You walked up to spot s. `ask` waits for a reply, `fight` for its end, `early` for the dark; `wrong` undid the step. */
export function come(j: Journey, e: Evening, s: EveningSpot, dark: boolean): Heard {
  const step: Step | undefined = e.steps[stepOf(j, e)], did = doneIn(j, e);
  if (!step?.spots.includes(s) || did.includes(s.id)) return { how: "done", said: [], ink: 0 };
  if (step.night && !dark) return { how: "early", said: [step.night] };
  if (step.order && step.spots.find((q) => !did.includes(q.id)) !== s) {
    j.evenings = { ...j.evenings, [e.id]: did.filter((id) => !step.spots.some((q) => q.id === id)) };
    return { how: "wrong", said: [step.order] };
  }
  if (s.replies) return { how: "ask", said: s.says, ink: 0 };
  if (s.fight) return { how: "fight", said: s.says, team: [{ id: s.fight.id, level: sections(REGIONS[e.n - 1]!)[e.k]!.level + s.fight.up, ...(s.fight.title && { title: s.fight.title }), ...(s.fight.at && { at: s.fight.at }) }] };
  return { how: "done", said: s.says, ink: finish(j, e, s) };
}
/** Your reply to spot s: what they say, and whether that was it. */
export function reply(j: Journey, e: Evening, s: EveningSpot, id: string): { said: string; right: boolean; ink: number } | null {
  const r = s.replies?.find((q) => q.id === id);
  if (!r || doneIn(j, e).includes(s.id)) return null;
  return { said: r.said, right: !r.wrong, ink: r.wrong ? 0 : finish(j, e, s) };
}
/** Spot `id`'s fight is over: won, the story goes on; lost, it waits there for you. */
export function foughtAt(j: Journey, id: string, won: boolean): string {
  const [story, spot] = id.split("/"), e = eveningOf(story ?? ""), s = e?.steps.flatMap((q) => q.spots).find((q) => q.id === spot);
  if (!e || !s?.fight) return "";
  if (won && !doneIn(j, e).includes(s.id)) finish(j, e, s);
  return s.fight[won ? "won" : "lost"];
}
