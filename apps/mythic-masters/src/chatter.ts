// The Book's chatter on the trail (#7209): after enough steps walked it speaks up unasked, only in a dead zone, with no
// fight, story beat, scene, arrival or lookout close on either side. Sometimes it guides you (the trail's objective from
// src/next.ts), and sometimes it only thirsts for more creatures. The lines are data (content/chatter.json, `bun run cms`,
// checked by `ChatterLines`). Pure and seeded, with no DOM and no clock: main.ts gives it each frame, src/bleed.ts writes what it
// says, and the tests play it.
import { mulberry32 } from "@rustybuns/util";
import { arr, obj, str, type Of } from "@rustybuns/util/guard";
import raw from "../content/chatter.json";

/** The lines file: thirst lines, and guide lines (a `{next}` in a guide line is the trail's objective). */
export const ChatterLines = obj({ thirst: arr(str(200), 300, { min: 30 }), guide: arr(str(200), 200, { min: 15 }) });
export type ChatterLines = Of<typeof ChatterLines>;
/** A broken lines file fails at load, not as a Book that goes quiet. */
export const LINES: ChatterLines = ChatterLines(raw);

/** How often the Book speaks up, from Settings: "off" never. */
export const CHATTER = ["often", "normal", "rare", "off"] as const;
export type Chatter = (typeof CHATTER)[number];
/** For each setting: the steps walked before it speaks, the shortest gap between two lines in seconds, and the soft
 *  maximum. Past that, a quarter of the steps is enough, so a slow walker still hears from it. */
export const PACE: Record<Exclude<Chatter, "off">, { steps: number; gap: number; soft: number }> = {
  often: { steps: 70, gap: 45, soft: 120 },
  normal: { steps: 160, gap: 90, soft: 240 },
  rare: { steps: 340, gap: 180, soft: 480 },
};

/** What holds the Book quiet, and for how many seconds after it ends. "foe" is a beast close enough to start a fight,
 *  which covers the seconds before a fight. "menu" covers a menu, the Compendium, a talk or a duel. */
export type Hold = "fight" | "foe" | "beat" | "arrival" | "lookout" | "menu" | "guide";
/** "guide" is a guide step on screen (src/guides.ts): the chatter keeps off it while it is read. */
export const BUFFER: Record<Hold, number> = { fight: 20, foe: 10, beat: 15, arrival: 12, lookout: 12, menu: 3, guide: 12 };
/** How often a guide line comes up when there is an objective to give. */
export const GUIDE_ODDS = 0.4;

/** One frame: seconds passed, steps walked in it, and whatever holds the Book quiet right now. */
export interface Now { dt: number; walked: number; hold: Hold | null }
export interface Said { kind: "guide" | "thirst"; line: string }

/** A shuffled bag: every line is said once before any line is said again. */
function bag(lines: readonly string[], rnd: () => number) {
  let left: string[] = [];
  return () => {
    if (!left.length) { left = [...lines]; for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [left[i], left[j]] = [left[j]!, left[i]!]; } }
    return left.pop()!;
  };
}

/** The Book's chatter for one session, seeded. Call `tick` every frame. It answers with a line when the Book speaks. */
export function chatter(seed: number, lines: ChatterLines = LINES) {
  const rnd = mulberry32(seed);
  const thirst = bag(lines.thirst, rnd), aimed = bag(lines.guide.filter((l) => l.includes("{next}")), rnd), tips = bag(lines.guide.filter((l) => !l.includes("{next}")), rnd);
  let steps = 0, since = 0, quiet = 0;
  return {
    /** Steps walked since the Book last spoke, seconds since then, and seconds of quiet still owed. */
    get state() { return { steps, since, quiet }; },
    /** Something happened that wants quiet around it, such as a story beat that did not run through a frame's `hold`. */
    mark(h: Hold) { quiet = Math.max(quiet, BUFFER[h]); },
    tick(now: Now, pace: Chatter, objective: () => string | null): Said | null {
      since += now.dt; steps += now.walked;
      if (now.hold) { quiet = Math.max(quiet, BUFFER[now.hold]); return null; }
      quiet = Math.max(0, quiet - now.dt);
      if (pace === "off" || quiet > 0) return null;
      const p = PACE[pace];
      if (since < p.gap || steps < (since >= p.soft ? p.steps / 4 : p.steps)) return null;
      steps = 0; since = 0;
      if (rnd() >= GUIDE_ODDS) return { kind: "thirst", line: thirst() };
      // with an objective, mostly the road; a tip now and then (and always one when there is no road to give)
      const road = rnd() < 0.7 ? objective() : null;
      return { kind: "guide", line: road ? aimed().replace("{next}", road) : tips() };
    },
  };
}
