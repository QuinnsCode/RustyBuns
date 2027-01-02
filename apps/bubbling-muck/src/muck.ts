// What is in the muck and what floats. A muck is a list of things that happened (`Happened`), oldest first: agents add
// decisions, a person steers, sinks or undoes. Everything else is worked out from that list, so undo is one more line.
import { arr, int, num, obj, oneOf, opt, or, str, type Of } from "@rustybuns/util/guard";

/** How high up a decision is: where we are going, how we get there, or one detail of it. */
export const LEVELS = ["direction", "approach", "detail"] as const;
export type Level = (typeof LEVELS)[number];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/, KEY = /^[A-F]$/;

const option = obj({
  k: str(1, { re: KEY }),
  /** The answer in a few words, and what it means. */
  s: str(60, { min: 1 }), t: opt(str(300)),
  /** A picture: shapes (draw.ts), or an https image. */
  draw: opt(str(2000)), img: opt(str(500, { re: /^https:\/\// })),
});
/** One thing a person should decide, or at least see (no options). */
export const decision = obj({
  id: str(64, { re: ID }), area: str(24, { min: 1 }), level: oneOf(LEVELS),
  /** A few words for lists, and the whole question. */
  short: str(32, { min: 1 }), q: str(200, { min: 1 }),
  why: opt(str(600)), options: or(arr(option, 4), []),
  /** The agent asking, the answer it leans to, and why. */
  by: opt(str(40)), pick: opt(str(1, { re: KEY })), pickWhy: opt(str(300)),
  /** How many things wait on this. */
  stuck: int(0, 99, 0),
  /** Only asked once decision `id` was answered with one of `in`. */
  after: opt(obj({ id: str(64, { re: ID }), in: arr(str(1, { re: KEY }), 4) })),
  link: opt(str(500, { re: /^https:\/\// })),
});
export type Decision = Of<typeof decision>;

const at = num(0, 8.64e15), id = str(64, { re: ID });
/** `answer`: an option's letter, `own` when the note is the answer, or `seen`. `reach`: this once, or a rule from here on. */
export const steer = obj({ do: oneOf(["steer"]), id, answer: str(4, { re: /^([A-F]|own|seen)$/ }), reach: oneOf(["now", "rule"]), note: opt(str(4000)), at,
  /** The `asked` of the question the person was looking at: an answer to words that have since changed settles nothing. */
  asked: opt(at) });
const sink = obj({ do: oneOf(["sink"]), id, at }), undo = obj({ do: oneOf(["undo"]), id, at });
const add = obj({ do: oneOf(["add"]), d: decision, at });
const kind = obj({ do: oneOf(["add", "steer", "sink", "undo"]) });
export type Steer = Of<typeof steer>;
/** What the person at the page may do. */
export type Act = Steer | Of<typeof sink> | Of<typeof undo>;
export type Happened = Act | Of<typeof add>;

export const act = (v: unknown): Act => { const k = kind(v).do; return k === "steer" ? steer(v) : k === "sink" ? sink(v) : undo(v); };
export const happened = (v: unknown): Happened => (kind(v).do === "add" ? add(v) : act(v));

export interface Item {
  d: Decision; at: number;
  /** When it was first asked in these words. */
  asked: number;
  /** What the person answered before the question changed, in the words it had then. */
  was?: string;
  state: "waiting" | "behind" | "steered" | "moot";
  steer?: Steer;
  sinks: number;
  /** A fork in the road: a choice that so much waits on, the small ones can only trickle after it. */
  fork: boolean;
  /** 0 to 1: how hard it pushes up. */
  press: number;
  /** Why it is where it is, strongest first. */
  because: string[];
}
export interface Muck { items: Item[]; pull: Map<string, number>; rules: Item[] }

/** What a person answers to: the question, and what each letter says. */
const meaning = (d: Decision) => JSON.stringify([d.q, d.options.map((o) => [o.k, o.s, o.t, o.draw, o.img])]);
const said = (d: Decision, s: Steer) => [d.options.find((x) => x.k === s.answer)?.s ?? (s.answer === "seen" ? "Seen" : ""), s.note].filter(Boolean).join(". ");
const lastSteer = (acts: readonly Act[]) => acts.findLast((a): a is Steer => a.do === "steer");

const HOUR = 3_600_000;
export const place = (d: Pick<Decision, "area" | "level">) => `${d.area}/${d.level}`;
const hold = (n: number) => Math.min(1.8, Math.max(0.4, n));
const fill = (x: number) => x / (1 + x);

/**
 * The muck as it stands at `now`. The feedback: each place (an area at a level) has a pull. Agree with the agents'
 * lean there and the next ones float a little lower, since they know your mind. Overrule them, and the next float higher.
 *
 * An answer is a letter, so it holds only for the words it was given to. Change the question or what a letter says, and
 * it comes back up as waiting.
 */
export function read(log: readonly Happened[], now: number): Muck {
  const all = new Map<string, { d: Decision; at: number; asked: number; was?: string; acts: Act[] }>();
  const order: { d: Decision; a: Act }[] = [];
  for (const h of log) {
    if (h.do === "add") {
      const had = all.get(h.d.id);
      if (!had) all.set(h.d.id, { d: h.d, at: h.at, asked: h.at, acts: [] });
      else {
        if (meaning(had.d) !== meaning(h.d)) {
          const old = lastSteer(had.acts);
          if (old) had.was = said(had.d, old);
          had.acts = had.acts.filter((a) => a.do !== "steer");
          had.asked = h.at;
        }
        had.d = h.d;
      }
      continue;
    }
    const it = all.get(h.id);
    if (!it) continue;
    if (h.do === "undo") { const gone = it.acts.pop(), i = order.findIndex((o) => o.a === gone); if (i >= 0) order.splice(i, 1); }
    else if (h.do !== "steer" || h.asked === undefined || h.asked === it.asked) { it.acts.push(h); order.push({ d: it.d, a: h }); }
  }
  const pull = new Map<string, number>();
  for (const { d, a } of order) {
    const k = place(d);
    if (a.do === "steer" && (a.answer === "seen" || !d.pick)) continue;
    pull.set(k, hold((pull.get(k) ?? 1) * (a.do === "sink" ? 0.85 : a.do === "steer" && a.answer === d.pick ? 0.88 : 1.25)));
  }
  const items = [...all.values()].map((it): Item => {
    const { d } = it, mine = lastSteer(it.acts), sinks = it.acts.filter((a) => a.do === "sink").length;
    const before = d.after && all.get(d.after.id), up = before && lastSteer(before.acts);
    const state = mine ? "steered" : !d.after || !before ? "waiting" : !up ? "behind" : d.after.in.includes(up.answer) ? "waiting" : "moot";
    const hours = Math.max(0, now - it.at) / HOUR, p = pull.get(place(d)) ?? 1, high = LEVELS.length - 1 - LEVELS.indexOf(d.level);
    const parts: [number, string][] = [
      [0.5 * fill(d.stuck * 0.5), `${d.stuck} ${d.stuck === 1 ? "thing waits" : "things wait"} on it`],
      [0.25 * fill(hours / 24), hours < 1 ? "just came up" : hours < 48 ? `${Math.round(hours)} h old` : `${Math.round(hours / 24)} days old`],
      [0.125 * high, d.level === "direction" ? "it sets the direction" : "it sets the approach"],
    ];
    const because = parts.filter(([n]) => n > 0.02).sort((a, b) => b[0] - a[0]).map(([, s]) => s);
    if (it.was !== undefined && !mine) because.push("it changed since you answered");
    if (sinks) because.push("you sank it");
    if (p > 1.05) because.push("you overrule agents here");
    if (p < 0.95 && !sinks) because.push("you agree with agents here");
    return { d, at: it.at, asked: it.asked, ...(it.was !== undefined && !mine ? { was: it.was } : {}), state, ...(mine ? { steer: mine } : {}), sinks, because,
      fork: !sinks && d.options.length > 1 && (d.stuck >= 6 || (d.level === "direction" && d.stuck >= 3)), press: Math.min(1, parts.reduce((n, [x]) => n + x, 0) * p * 0.6 ** sinks) };
  }).sort((a, b) => b.press - a.press || a.at - b.at || (a.d.id < b.d.id ? -1 : 1));
  return { items, pull, rules: items.filter((i) => i.steer?.reach === "rule") };
}

/** An answer in words: what an agent needs to carry on. */
export const inWords = (i: Item): string => (i.steer ? said(i.d, i.steer) : "");
