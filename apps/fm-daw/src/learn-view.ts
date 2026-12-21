// How this browser wants Learn shown, kept locally (no account) like lessons-done.ts: the tune-your-view quiz's
// answers, a skip, and the "See everything" switch. The answers order Learn's paths (paths.ts LEARN_PATHS): the best
// fit on top and open, the other fits folded under it, the rest hidden until "See everything". Pure but for the store;
// the board that asks and draws is src/learn-board.ts. Read through a guard: anything else in the key reads as a
// first visit.
import { bool, check, obj, oneOf, opt } from "@rustybuns/util/guard";
import { LEARN_PATHS, type LearnPath, type Subject } from "./paths.ts";

export const LEARN_VIEW_KEY = "qollab-studio:learn-view";

/** The quiz: one tap per question. Each answer is an id; SAY is its button's words. */
const WANT = ["play", "pedal", "why", "boards", "new"] as const, AGE = ["kid", "teen", "adult"] as const, GEAR = ["no", "some", "yes"] as const;
export const QUIZ = [
  { id: "want", ask: "I want to…", picks: WANT },
  { id: "age", ask: "How old are you?", picks: AGE },
  { id: "gear", ask: "Have you set up a guitar amp or a PA before?", picks: GEAR },
] as const;
export const SAY: Record<(typeof QUIZ)[number]["picks"][number], string> = {
  play: "Play", pedal: "Build a guitar pedal", why: "Know why diodes do that", boards: "Make circuit boards", new: "I'm just starting out",
  kid: "Under 13", teen: "13 to 18", adult: "18 or over", no: "Not yet", some: "A bit", yes: "Lots",
};

/** The view as stored: the answers given, a skip, and the switch. */
export const LearnView = obj({ want: opt(oneOf(WANT)), age: opt(oneOf(AGE)), gear: opt(oneOf(GEAR)), skipped: opt(bool()), all: opt(bool()) });
export type LearnView = ReturnType<typeof LearnView>;

/** The quiz is done once every question has an answer, or it was skipped. */
export const tuned = (v: LearnView) => !!v.skipped || QUIZ.every((q) => v[q.id] !== undefined);

const WANTS: Record<NonNullable<LearnView["want"]>, Subject> = { play: "setup", pedal: "ee", why: "physics", boards: "boards", new: "setup" };

/** How well a path fits the answers: above 0 it is shown, the highest on top. */
function fit(p: LearnPath, v: LearnView): number {
  let n = 0;
  if (v.want && WANTS[v.want] === p.subject) n += 10;
  if (v.want === "new" && p.level === "explore") n += 6;
  if (v.age === "kid") n += p.level === "explore" ? 8 : -8;
  if (v.age === "teen" && p.level === "explore") n += 3;
  if (v.age === "adult" && p.level === "path") n += 3;
  if (v.gear === "no" && p.subject === "setup") n += 4;
  return n;
}

export type Shown = { path: LearnPath; open: boolean; hidden: boolean };
/** Learn's paths in the order the view puts them: the best fit on top, the other fits under it, the rest hidden unless
 *  "See everything" is on (they then sit at the end). The best fit with lessons is the one open. Skipped or not asked
 *  yet, it is the paths in their own order, the set-up course open. */
export function arrange(v: LearnView): Shown[] {
  if (!tuned(v) || v.skipped) return LEARN_PATHS.map((path, i) => ({ path, open: i === 0, hidden: false }));
  const ranked = LEARN_PATHS.map((path, i) => ({ path, n: fit(path, v), i })).sort((a, b) => b.n - a.n || a.i - b.i);
  // open the best fit that has lessons: a "coming soon" card on top doesn't fold the course under it
  const first = ranked.find((r) => r.path.groups.length)?.path;
  return ranked.map((r, i) => ({ path: r.path, open: r.path === first, hidden: r.n <= 0 && i > 0 && !v.all }));
}

type Store = Pick<Storage, "getItem" | "setItem">;
/** The view kept in this browser; nothing kept (or the wrong shape) is a first visit. */
export function learnView(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): LearnView {
  let saved: unknown = {};
  try { saved = JSON.parse(store?.getItem(LEARN_VIEW_KEY) ?? "{}"); } catch { /* not JSON: a first visit */ }
  return check(LearnView, saved) ?? {};
}
/** Keep a change to the view (an answer, a skip, the switch). */
export function keepLearnView(v: LearnView, store: Store | undefined = globalThis.localStorage): void {
  try { store?.setItem(LEARN_VIEW_KEY, JSON.stringify(v)); } catch { /* storage full or off: the view lasts this visit */ }
}
