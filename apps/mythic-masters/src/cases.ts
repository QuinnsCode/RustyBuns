// Cases (#8224): the story of each region. By day you ask, by night you hunt. Each playable region has one case, about
// its mythic, and a case is three questions: what it is, when it walks and where it sleeps. Each question starts with
// three answers. What people tell you either backs an answer or strikes one out, and some of them are wrong or lying, so
// only a struck answer counts: when one is left for all three, the case is solved and the lair opens after dark. Every
// `where` answer still standing keeps the search ring on the map wide. A few regions have a second case, a cryptid with
// no lair: a whole range of ground that runs warm near it and cold away from it (the wampus cat).
// The words and the clues are content/cases/<region>.json, checked here. No three.js and no DOM.
import { clamp } from "@rustybuns/util";
import { arr, Bad, int, num, obj, oneOf, opt, str, type Guard, type Of } from "@rustybuns/util/guard";
import { mythicOf, SECTIONS, type Journey } from "./journey.ts";
import { REGIONS } from "./regions.ts";
import { pointAt, TRAILS } from "./world/trail.ts";
import { arenaOf } from "./world/world.ts";
import pines from "../content/cases/pine-barrens.json";
import hollows from "../content/cases/appalachian-hollows.json";
import north from "../content/cases/great-north-woods.json";
import northwest from "../content/cases/pacific-northwest-rainforest.json";
import lakes from "../content/cases/great-lakes-and-lake-champlain.json";
import desert from "../content/cases/southwest-desert.json";
import bayou from "../content/cases/bayou-and-everglades.json";
import ozarks from "../content/cases/ozarks-and-the-southern-plains.json";
import valley from "../content/cases/valley-of-mexico.json";

export const ASKS = ["what", "when", "where"] as const;
export type Ask = (typeof ASKS)[number];
/** The six people of a region's city (src/world/cities.ts). */
export const CITY_PEOPLE = ["doctor", "editor", "barkeep", "fisher", "kid", "stranger"] as const;

const Line = str(400, { min: 1 });
const Answer = obj({ id: str(32, { min: 1 }), text: str(120, { min: 1 }), /** A `where` answer: the trail section it means. */ k: opt(int(0, SECTIONS - 1)) });
const Clue = obj({
  id: str(32, { min: 1 }),
  /** Where it is told: `city:<n>:<who>`, `town:<n>:<k>:<role>` (the town at section k; clerk, cook, manager or witness),
   *  `cave:<n>` (the cache) or `trail:<n>:<k>` (a sign lying on the trail in section k). */
  at: str(40, { min: 1 }),
  /** A second place that tells it, so no clue hangs on one door. */
  or: opt(str(40)),
  time: opt(oneOf(["day", "night"] as const)),
  who: str(40, { min: 1 }), line: Line,
  /** The answer it backs, true or not, and the answers it strikes out for good. */
  says: opt(str(32)), strikes: opt(arr(str(32), 4)),
  /** What the Book writes beside it. */
  note: str(160, { min: 1 }),
});
export type Clue = Of<typeof Clue>;
const File = obj({
  region: str(64, { min: 1 }), title: str(80, { min: 1 }), open: Line,
  answers: obj({ what: arr(Answer, 4, { min: 3 }), when: arr(Answer, 4, { min: 3 }), where: arr(Answer, 4, { min: 3 }) }),
  truth: obj({ what: str(32), when: str(32), where: str(32) }),
  /** The hour of night it walks: the lair opens then. */
  hour: num(0, 24),
  clues: arr(Clue, 12, { min: 6 }),
  /** What the Book says when the last answer falls into place, and the odd detail that only makes sense in the next region. */
  solved: Line, thread: Line,
  /** The Book by day and at dusk while the case is open. */
  day: arr(str(160, { min: 1 }), 4, { min: 1 }), dusk: arr(str(160, { min: 1 }), 4, { min: 1 }),
  /** A second quarry with no lair: its ground runs warm near `k` on the trail, and it is gone `reach` metres out. */
  range: opt(obj({ creature: str(64), k: int(0, SECTIONS - 1), reach: num(200, 4000), cold: Line, cool: Line, warm: Line, hot: Line })),
});
export type CaseFile = Of<typeof File>;

const PLACE = /^(?:city:(\d+):(\w+)|town:(\d+):(\d+):(clerk|cook|manager|witness)|cave:(\d+)|trail:(\d+):(\d+))$/;
/** A case file that can be solved: every wrong answer is told by someone and struck by someone, the right one by nobody. */
export const Case: Guard<CaseFile> = (v) => {
  const c = File(v), ids = new Set(ASKS.flatMap((a) => c.answers[a].map((x) => x.id)));
  if (ids.size !== ASKS.reduce((n, a) => n + c.answers[a].length, 0)) throw new Bad("answers with ids of their own", ["answers"]);
  const struck = new Set(c.clues.flatMap((x) => x.strikes ?? [])), said = new Set(c.clues.flatMap((x) => (x.says ? [x.says] : [])));
  for (const id of [...struck, ...said]) if (!ids.has(id)) throw new Bad(`an answer, not ${id}`, ["clues"]);
  for (const a of ASKS) for (const x of c.answers[a]) {
    const right = x.id === c.truth[a];
    if (right === struck.has(x.id)) throw new Bad(right ? `${x.id} is the truth: nothing may strike it` : `a clue that strikes ${x.id}`, ["clues"]);
    if (a === "where" && x.k === undefined) throw new Bad("the section it means", ["answers", "where", x.id]);
  }
  for (const a of ASKS) if (!c.answers[a].some((x) => x.id === c.truth[a])) throw new Bad("one of the answers", ["truth", a]);
  if (new Set(c.clues.map((x) => x.id)).size !== c.clues.length) throw new Bad("clues with ids of their own", ["clues"]);
  c.clues.forEach((x, i) => {
    for (const at of [x.at, x.or]) if (at !== undefined && !PLACE.test(at)) throw new Bad("a place that tells it", ["clues", i, "at"]);
    // a city may not stand yet: what it tells has to be heard somewhere else too
    if (x.at.startsWith("city:") && (!x.or || x.or.startsWith("city:"))) throw new Bad("a second place outside the city", ["clues", i, "or"]);
  });
  return c;
};

/** Every case, by region number. A broken file stops the game here, not on the trail. */
export const CASES = new Map<number, CaseFile>([pines, hollows, north, northwest, lakes, desert, bayou, ozarks, valley].map((raw) => {
  const c = Case(raw), g = REGIONS.find((r) => r.id === c.region);
  if (!g) throw new Bad("a region", ["region"]);
  return [g.n, c];
}));
export const caseOf = (n: number): CaseFile | undefined => CASES.get(n);

type Log = Pick<Journey, "cases" | "cleared">;
/** Kept in place of a clue: this save was walking the region before there were cases, so its lair is open. */
const BEFORE = "before";
/** The clues you have heard in region n, in the order you heard them. */
export function heardIn(j: Log | null, n: number): Clue[] {
  const c = CASES.get(n);
  return c ? (j?.cases?.[n] ?? []).flatMap((id) => c.clues.find((x) => x.id === id) ?? []) : [];
}
/** The answers still standing for `ask`. */
export function standing(j: Log | null, n: number, ask: Ask) {
  const struck = new Set(heardIn(j, n).flatMap((x) => x.strikes ?? []));
  return (CASES.get(n)?.answers[ask] ?? []).filter((x) => !struck.has(x.id));
}
/** Whether region n's lair is known. A region with no case, one whose mythic you beat, and one you were already walking
 *  when cases came in (a save with no `cases`) are never shut. */
export function solved(j: Log | null, n: number): boolean {
  if (!j || !CASES.has(n) || (j.cleared[n] ?? 0) >= SECTIONS) return true;
  if (j.cases ? j.cases[n]?.includes(BEFORE) : (j.cleared[n] ?? 0) > 0) return true;
  return ASKS.every((a) => standing(j, n, a).length === 1);
}
/** What is still open, as the Book asks it: "what it is and when it walks". Empty once solved. */
export function missing(j: Log | null, n: number): string {
  if (solved(j, n)) return "";
  const say: Record<Ask, string> = { what: "what it is", when: "when it walks", where: "where it sleeps" };
  const open = ASKS.flatMap((a) => (standing(j, n, a).length > 1 ? [say[a]] : []));
  return open.length < 2 ? open.join("") : `${open.slice(0, -1).join(", ")} and ${open.at(-1)}`;
}

/** What a place tells you now: the clues there you have not heard, at this time of day. */
export function toldAt(j: Log | null, place: string, dark: boolean): { n: number; clue: Clue }[] {
  if (!j) return [];
  const m = PLACE.exec(place), n = Number(m?.[1] ?? m?.[3] ?? m?.[6] ?? m?.[7]);
  const had = j.cases?.[n] ?? [];
  return (CASES.get(n)?.clues ?? []).flatMap((clue) =>
    (clue.at === place || clue.or === place) && !had.includes(clue.id) && (!clue.time || (clue.time === "night") === dark) ? [{ n, clue }] : []);
}
/** Writes clue `id` of region n into the journal. What it did: nothing new, struck something out, or solved the case. */
export function hear(j: Journey, n: number, id: string): "had" | "heard" | "struck" | "solved" {
  const clue = CASES.get(n)?.clues.find((x) => x.id === id);
  if (!clue || j.cases?.[n]?.includes(id)) return "had";
  // a save from before cases keeps the regions it was walking open once it starts to keep clues
  j.cases ??= Object.fromEntries(Object.entries(j.cleared).flatMap(([k, done]) => (done ? [[k, [BEFORE]]] : [])));
  const was = solved(j, n);
  j.cases = { ...j.cases, [n]: [...(j.cases[n] ?? []), id] };
  return !was && solved(j, n) ? "solved" : clue.strikes?.length ? "struck" : "heard";
}

/** The sign of a `trail:<n>:<k>` place on the ground: the middle of its section's stretch of trail. */
export function trailSpot(n: number, k: number): { x: number; z: number } | undefined {
  const t = TRAILS.get(n), end = t?.stones[k];
  if (!t || !end) return undefined;
  const along = (p: { x: number; z: number }) => { let best = 0, d = Infinity; t.pts.forEach((q, i) => { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < d) { d = e; best = t.at[i]!; } }); return best; };
  const from = k ? along(t.stones[k - 1]!) : 0;
  return pointAt(t, (from + along(end)) / 2);
}
export const SIGN_R = 12; // walk this close to a trail sign to read it
/** Region n's trail signs you have not read, with the ones that only show at the other end of the day left out. */
export function signs(j: Log | null, n: number, dark: boolean): { clue: Clue; at: { x: number; z: number } }[] {
  const had = j?.cases?.[n] ?? [];
  if (!j) return [];
  return (CASES.get(n)?.clues ?? []).flatMap((clue) => {
    const m = /^trail:(\d+):(\d+)$/.exec(clue.at), at = m && trailSpot(Number(m[1]), Number(m[2]));
    return at && !had.includes(clue.id) && (!clue.time || (clue.time === "night") === dark) ? [{ clue, at }] : [];
  });
}

export interface Ring { x: number; z: number; r: number }
/** The ring round everywhere it could still be: `pad` metres past the furthest of them, and never smaller than `least`. */
export function ringRound(pts: readonly { x: number; z: number }[], pad: number, least: number): Ring {
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length, z = pts.reduce((s, p) => s + p.z, 0) / pts.length;
  return { x, z, r: Math.max(least, ...pts.map((p) => Math.hypot(p.x - x, p.z - z) + pad)) };
}
/** Where to look, on the map: a ring round every `where` answer still standing, and only the lair once one is left. */
export function ringOf(j: Log | null, n: number): Ring | null {
  const g = REGIONS[n - 1], stones = TRAILS.get(n)?.stones;
  if (!j || !g || !stones || !CASES.has(n) || (j.cleared[n] ?? 0) >= SECTIONS) return null;
  if (solved(j, n)) return { ...arenaOf(g), r: 60 };
  return ringRound(standing(j, n, "where").flatMap((a) => stones[a.k!] ?? arenaOf(g)), 200, 250);
}

/** How warm the ground is for region n's ranging cryptid, 0 (gone) to 1 (it is here), and what the Book says of it. */
export function warmth(n: number, x: number, z: number): { creature: string; heat: number; band: "cold" | "cool" | "warm" | "hot"; line: string } | null {
  const r = CASES.get(n)?.range, at = r && trailSpot(n, r.k);
  if (!r || !at) return null;
  const heat = clamp(1 - Math.hypot(x - at.x, z - at.z) / r.reach, 0, 1), band = heat > 0.85 ? "hot" : heat > 0.5 ? "warm" : heat > 0.15 ? "cool" : "cold";
  return { creature: r.creature, heat, band, line: r[band] };
}

/** The Book on an open case, by day (who have you not asked) or at dusk (are you ready), a different line each `turn`. */
export function nag(j: Log | null, n: number, dark: boolean, turn = 0): string | null {
  const c = CASES.get(n);
  if (!c || solved(j, n)) return null;
  const list = dark ? c.dusk : c.day;
  return list[turn % list.length]!.replaceAll("{missing}", missing(j, n));
}

/** The journal lists the answers in an order that says nothing: the files write the true one first. */
const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; };
/** The journal's page on region n: the three questions with what is struck, and every clue as you heard it. */
export function casePage(j: Log | null, n: number) {
  const c = CASES.get(n), g = REGIONS[n - 1];
  if (!c || !g) return null;
  const heard = heardIn(j, n), struck = new Set(heard.flatMap((x) => x.strikes ?? [])), done = solved(j, n);
  return {
    title: c.title, open: c.open, done, beaten: (j?.cleared[n] ?? 0) >= SECTIONS,
    quarry: done ? mythicOf(g).name : null,
    asks: ASKS.map((ask) => ({ ask, answers: [...c.answers[ask]].sort((a, b) => hash(a.id) - hash(b.id)).map((a) => ({ text: a.text, struck: struck.has(a.id), sure: done && a.id === c.truth[ask] })) })),
    // a clue is crossed out once something else struck the answer it backed
    clues: heard.map((x) => ({ who: x.who, line: x.line, note: x.note, wrong: !!x.says && struck.has(x.says) })),
    left: c.clues.length - heard.length, solved: done ? c.solved : null, thread: done ? c.thread : null,
  };
}
