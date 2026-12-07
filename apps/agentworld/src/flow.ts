// Where the person is between "no agent yet" and "my world is made": one state, moved only by real signals (a Copy
// click, the relay's hello or bye, an agent's call, the world frame's word, the clock). The console's screen, the
// MCP pill, the small card and the help text all read it (ProfilePage.ts), so they can't disagree. Pure: no DOM, no
// clock of its own.
//
//   need-agent -copied-> waiting -heard or call-> connected -build or edit-> building -clean load-> made
//   waiting -60 s, nothing heard-> help
//   connected, building, made -stream closed, or quiet too long-> lost -heard again-> back where it was
import { ACTIVE_MS, GONE_MS, STALE_MS } from "./tools.ts";

export type State = "need-agent" | "waiting" | "help" | "connected" | "building" | "made" | "lost";
/** How far the world has got, whether or not the agent is there: what an agent that comes back returns to. */
export type World = "none" | "building" | "made";
/** What the person copied: Claude Code's terminal line, the agent folder's clone lines (folderWords.ts), or the prompt
 *  for a chat-only agent. */
export type Via = "line" | "folder" | "prompt";

export interface Flow {
  readonly state: State;
  readonly world: World;
  readonly via: Via | null;
  /** The agent's name, as the page shows it. */
  readonly agent: string | null;
  /** When an agent was last heard from, and the time at the last signal that said. */
  readonly at: number | null;
  readonly now: number;
  /** The agent holds its MCP stream open. */
  readonly held: boolean;
  /** Waiting since (null: since the next tick). */
  readonly since: number | null;
  /** No error since the frame last started. */
  readonly clean: boolean;
}

export type Signal =
  | { readonly type: "copied"; readonly via: Via }
  | { readonly type: "tick"; readonly now: number }
  /** The relay heard from an agent `ago` ms before `now`; `live` null when it didn't say whether a stream is held. */
  | { readonly type: "heard"; readonly now: number; readonly ago: number; readonly live: boolean | null; readonly agent: string | null }
  /** The agent's last MCP stream closed. */
  | { readonly type: "left"; readonly now: number }
  /** The room is out of reach, so nothing says a stream is still held. */
  | { readonly type: "offline" }
  /** An agent's call that changes no world (a status, a read). */
  | { readonly type: "call" }
  /** An agent's build or edit landed. */
  | { readonly type: "wrote" }
  | { readonly type: "frame"; readonly what: "start" | "error" | "loaded" };

/** How long after Copy, with nothing heard, before the console says what to check. */
export const STUCK_MS = 60_000;

/** A page opening: a world the server says is made opens as made. */
export const begin = (made: boolean): Flow => ({
  state: made ? "made" : "need-agent", world: made ? "made" : "none", via: null, agent: null, at: null, now: 0, held: false, since: null, clean: true,
});

/** Past the gate: the screens of someone whose agent has connected (lost is one that had). */
export const connected = (f: Flow) => f.state === "connected" || f.state === "building" || f.state === "made";

const reached = (world: World): State => (world === "none" ? "connected" : world);

export type Mcp = "off" | "on" | "quiet";
const age = (f: Pick<Flow, "at" | "now" | "held">): Mcp =>
  // A held stream checks in (stream.ts), so it counts for STALE_MS after the last time; with none held, ACTIVE_MS.
  f.at !== null && f.now - f.at < (f.held ? STALE_MS : ACTIVE_MS) ? "on" : f.at !== null && f.now - f.at < GONE_MS ? "quiet" : "off";
/** The pill's and the card's colour: off before an agent and once it is lost; with one, on, or quiet for a while. */
export const mcp = (f: Flow): Mcp => (connected(f) ? age(f) : "off");

export function next(f: Flow, s: Signal): Flow {
  switch (s.type) {
    case "copied":
      return f.state === "need-agent" ? { ...f, state: "waiting", via: s.via, since: null } : { ...f, via: s.via };
    case "tick": {
      const g = { ...f, now: s.now };
      if (f.state === "waiting") {
        const since = f.since ?? s.now;
        return { ...g, since, state: s.now - since >= STUCK_MS ? "help" : "waiting" };
      }
      return connected(f) && f.at !== null && age(g) === "off" ? { ...g, state: "lost" } : g;
    }
    case "heard": {
      const g = { ...f, now: s.now, at: Math.max(f.at ?? 0, s.now - s.ago), held: s.live ?? f.held, agent: s.agent ?? f.agent };
      if (age(g) !== "off") return { ...g, state: reached(f.world) };
      // Heard long ago (a page opened later): an agent that was here has gone. A wait under way goes on.
      return f.state === "waiting" || f.state === "help" ? g : { ...g, state: "lost" };
    }
    case "left": {
      const g = { ...f, now: s.now, held: false, at: null };
      return connected(f) ? { ...g, state: "lost" } : g;
    }
    case "offline": return { ...f, held: false };
    case "call": return { ...f, state: reached(f.world), agent: f.agent ?? "Your agent" };
    case "wrote": {
      const world: World = f.world === "made" ? "made" : "building";
      return { ...f, world, state: world, agent: f.agent ?? "Your agent" };
    }
    case "frame": {
      if (s.what !== "loaded") return { ...f, clean: s.what === "start" };
      if (!f.clean || f.world !== "building") return f;
      return { ...f, world: "made", state: f.state === "building" ? "made" : f.state };
    }
  }
}
