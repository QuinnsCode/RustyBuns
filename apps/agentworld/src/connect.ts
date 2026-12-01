// The connect check (#6682): which steps of connecting Claude Code the room has heard, and the first one missing.
// Claude Code's line tells the room it ran once `claude mcp add` worked (doors.ts: POST <room>/added), and Claude tells
// it it started with the room's MCP line (any MCP request: relay.ts). The room keeps when it last heard each (home.ts)
// and answers GET <room>/check with how long ago; the page asks while it says "Not connected yet?" and shows the step
// that failed instead of a list of guesses (ProfilePage.ts).
import { bool, check, int, nul, obj, type Of } from "@rustybuns/util/guard";
import { Data, Effect } from "effect";

const ago = nul(int(0, Number.MAX_SAFE_INTEGER));
/** The room's answer: how many ms ago the line ran and an agent was last heard (null: never), and whether an agent
 *  holds its stream open. */
export const Steps = obj({ line: ago, heard: ago, held: bool() });
export type Steps = Of<typeof Steps>;

/** Where connecting stands: `room`, this page can't reach the room; `line`, the line hasn't run in a Terminal;
 *  `claude`, it ran but Claude hasn't come with it; `ok`, an agent is here. */
export type Verdict = "room" | "line" | "claude" | "ok";

/** `within`: ms since the person copied the line. A step heard before that is from another time and doesn't count. */
export const verdict = (s: Steps, within: number): Verdict => {
  const lately = (a: number | null) => a !== null && a <= within;
  if (s.held || lately(s.heard)) return "ok";
  return lately(s.line) ? "claude" : "line";
};

/** The room didn't answer, or answered something that isn't a check. */
export class Unreachable extends Data.TaggedError("Unreachable")<{ readonly why: string }> {}

/** What asks the room: fetch, or a test's stand-in. */
export type Get = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

/** Ask the room (GET /api/r/<room>/check) and say where connecting stands. A slow or failed ask is tried twice more;
 *  a room that never answers is a verdict too ("room"), never an error the page has to handle. */
export const connectCheck = (room: string, within: number, get: Get = fetch): Effect.Effect<Verdict> =>
  Effect.tryPromise({
    try: async (signal) => {
      const r = await get(`/api/r/${room}/check`, { signal });
      if (!r.ok) throw new Error(`status ${r.status}`);
      const body: unknown = await r.json();
      return body;
    },
    catch: (e) => new Unreachable({ why: String(e) }),
  }).pipe(
    Effect.timeout("5 seconds"),
    Effect.flatMap((v) => {
      const steps = check(Steps, v);
      return steps ? Effect.succeed(verdict(steps, within)) : Effect.fail(new Unreachable({ why: "not a check" }));
    }),
    Effect.retry({ times: 2 }),
    Effect.orElseSucceed((): Verdict => "room"),
  );
