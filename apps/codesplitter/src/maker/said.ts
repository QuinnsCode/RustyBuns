// What an open game last said of itself, on its way to the maker's agent (#8678): the game answers the page it is framed in
// (BOOT, play.ts), the page passes it on with the maker's sign-in, and the agent reads it with its key. All of it is the game's
// own words, so each end reads it through these guards, and it is only ever text.
import { arr, int, nul, obj, str, type Of } from "@rustybuns/util/guard";

/** The most that is passed on: characters of `state()` as JSON, errors, and characters of one error. */
export const STATE_MAX = 8_000, ERRORS_MAX = 5, ERROR_MAX = 1_000;

/** `version` is the game's files as they were when it loaded, `running` the seconds since, `state` what its `state()` answers, as JSON (null: it has none). */
export const Said = obj({ version: str(40, { min: 0 }), running: int(0, 1e9), state: nul(str(STATE_MAX)), errors: arr(str(ERROR_MAX, { min: 0 }), ERRORS_MAX) });
export type Said = Of<typeof Said>;
/** What the page passes on. `said` is null while the game is open and doesn't answer: still loading, or stuck. */
export const Report = obj({ said: nul(Said) });
export type Report = Of<typeof Report>;
/** A report as it is kept beside the key, with when it came. */
export const Kept = obj({ at: int(0, 1e15), said: nul(Said) });

/** How often the page asks the game, and how often it passes on an answer that hasn't changed. */
export const ASK_MS = 2_500, BEAT_MS = 10_000;
/** A report older than this says nothing about now: the page is closed, or out of sight. */
export const FRESH_MS = 30_000;
/** Asked this many times with no answer, the game is stuck or still loading. */
const MISSES = 3;

/** Decides what to pass on, and when. Pure: the page asks the game each time `tick` runs, and sends what it gives back. */
export function teller() {
  let said: Said | null = null, missed = 0, told = "", at = 0;
  return {
    heard(s: Said) { said = s; missed = 0; },
    /** Out of sight the game stands still, and the page with it: what it said before is old when it is seen again. */
    rest() { said = null; missed = 0; },
    /** It didn't arrive, so it goes again. */
    lost() { told = ""; },
    tick(now: number): Report | null {
      if (missed >= MISSES) said = null;
      else if (!said) { missed++; return null; }
      missed++;
      const words = JSON.stringify(said && [said.version, said.state, said.errors]);
      if (words === told && now - at < BEAT_MS) return null;
      told = words; at = now;
      return { said };
    },
  };
}
