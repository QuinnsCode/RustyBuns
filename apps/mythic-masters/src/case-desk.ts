// The case system (src/cases.ts) at play: what the world asks it for, and what the page says back. The world tells it
// where you are and who you stand by; it writes the clue into the journey, and the Book remarks on it.
import { esc } from "@rustybuns/util";
import { ASKS, CASES, casePage, hear, missing, nag, ringOf, SIGN_R, signs, solved, standing, toldAt, warmth, type Clue } from "./cases.ts";
import type { Journey } from "./journey.ts";
import { lead } from "./next.ts";
import { REGIONS } from "./regions.ts";
import type { Site } from "./world/ground-of.ts";

export interface CaseHooks {
  /** Asks a place (`town:<n>:<k>:<role>`, `city:<n>:<who>`, `cave:<n>`): what they say, as a toast's line, or null.
   *  `as` is their name, when the place knows it. */
  ask(place: string, dark: boolean, as?: string): string | null;
  /** The trail signs of region n you have not read. */
  signs(n: number, dark: boolean): { x: number; z: number }[];
  /** What the ones you are hunting in region n left on the ground, at the last sign you read and the next. */
  marks?(n: number): readonly Site[];
  /** You stand at (x, z) in region n: a sign read or the ground's warmth changing, as a toast's line, or null. */
  at(n: number, x: number, z: number, dark: boolean): string | null;
  /** Where to look, for the map. */
  ring(n: number): { x: number; z: number; r: number; sure: boolean } | null;
}

/** `say` is the Book speaking on the trail; `saved` runs once a clue is written. */
export function caseDesk(journey: () => Journey | null, say: (line: string) => void, saved: () => void) {
  let felt = "", turn = 0, wasDark: boolean | null = null;
  function take(j: Journey, n: number, clue: Clue, as = clue.who): string {
    const left = () => ASKS.reduce((sum, a) => sum + standing(j, n, a).length, 0), had = left(), did = hear(j, n, clue.id), gone = had - left(), c = CASES.get(n)!;
    saved();
    // a clue that rules an answer out says so, and where the next one is
    say(did === "solved" ? c.solved : gone && !solved(j, n) ? `${clue.note} I have crossed out ${gone > 1 ? `${gone} wrong answers` : "a wrong answer"}. ${lead(j, n).line}` : clue.note);
    return `${as}: ${clue.line}`;
  }
  const hooks: CaseHooks = {
    ask(place, dark, as) {
      const j = journey(), t = toldAt(j, place, dark)[0];
      return j && t ? take(j, t.n, t.clue, as) : null;
    },
    signs: (n, dark) => signs(journey(), n, dark).map((s) => s.at),
    at(n, x, z, dark) {
      const j = journey();
      if (!j) return null;
      const s = signs(j, n, dark).find((q) => Math.hypot(q.at.x - x, q.at.z - z) < SIGN_R);
      if (s) return take(j, n, s.clue);
      // dusk and dawn: is the case ready?
      if (wasDark !== null && wasDark !== dark) { const line = nag(j, n, dark, turn++); if (line) say(line); }
      wasDark = dark;
      const w = warmth(n, x, z), key = w ? `${n}:${w.band}` : "";
      if (key === felt) return null;
      const had = felt;
      felt = key;
      return w && had.startsWith(`${n}:`) ? w.line : null; // stepping over the border says nothing yet
    },
    ring(n) { const j = journey(), r = ringOf(j, n); return r && { ...r, sure: solved(j, n) }; },
  };
  return {
    hooks,
    /** The lair of region n: open, or what the Book says at its shut mouth. */
    shut(n: number): string | null {
      const j = journey();
      return solved(j, n) ? null : `The cave is empty. You came without knowing ${missing(j, n)}. Go and ask, and come back when you do.`;
    },
    hour: (n: number) => CASES.get(n)?.hour,
    /** Region n's case as the journal prints it ("" for a region without one). */
    page(n: number): string {
      const p = casePage(journey(), n);
      if (!p) return "";
      const ASK = { what: "What is it?", when: "When does it walk?", where: "Where does it sleep?" };
      return `<section class="case${p.done ? " done" : ""}"><h3>${esc(p.title)}</h3><p class="dim">${esc(REGIONS[n - 1]!.name)}. ${esc(p.open)}</p>`
        + p.asks.map((q) => `<h4>${ASK[q.ask]}</h4><ul class="answers">${q.answers.map((a) => `<li class="${a.struck ? "struck" : a.sure ? "sure" : ""}">${a.struck ? `<s>${esc(a.text)}</s>` : esc(a.text)}</li>`).join("")}</ul>`).join("")
        + (p.clues.length ? `<ol class="clues">${p.clues.map((c) => `<li${c.wrong ? ' class="wrong"' : ""}><b>${esc(c.who)}:</b> ${esc(c.line)}<span class="jot">${esc(c.note)}</span></li>`).join("")}</ol>` : `<p class="dim">Nobody has told you anything yet. You have not asked.</p>`)
        + (p.solved ? `<p class="spoken">${esc(p.solved)}</p>` : `<p class="dim">${p.left} ${p.left === 1 ? "person or place" : "people and places"} left to ask.</p>`)
        + (p.beaten && p.thread ? `<p class="spoken">${esc(p.thread)}</p>` : "") + `</section>`;
    },
    /** For an agent: region n's case, `hear` one clue, or `solve` it outright. */
    state: (n: number) => ({ solved: solved(journey(), n), missing: missing(journey(), n), ring: ringOf(journey(), n), page: casePage(journey(), n), signs: { day: signs(journey(), n, false).map((s) => s.at), night: signs(journey(), n, true).map((s) => s.at) } }),
    hear(n: number, id: string) { const j = journey(), c = CASES.get(n)?.clues.find((x) => x.id === id); return j && c ? take(j, n, c) : null; },
    solve(n: number) { const j = journey(); if (j) { for (const c of CASES.get(n)?.clues ?? []) hear(j, n, c.id); saved(); } return solved(j, n); },
  };
}
