// The page as one Effect UI component: a Model (the world's files, what they were before each change, the agent's
// last calls), messages for what happened (an agent called a tool, a person clicked undo or start over), and a view:
// the world in its sealed frame (world.ts) with the console over it, and the landing before it.
// Every change, the agent's or a person's, goes through `update` and ends by reporting the page (ReportPage), which
// answers the agent's waiting tool call and keeps page_read current. The console says where the agent is (the step
// strip) and how to connect one: a prompt to paste into any agent that can run curl, or one `mcp add` line for each
// terminal agent.
import { Command, Component, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Queue, Schema, Stream } from "effect";
import { runCommand } from "@rustybuns/util/commands";
import { Agent, Call, Seen } from "./agent.ts";
import { NOTE_MAX } from "./answers.ts";
import { ASKS } from "./asks.ts";
import { DragConsole } from "./dragMount.ts";
import { backdropUrl, listing, Page, starter } from "./page.ts";
import { exportGif, type GifState, watchGif } from "./pictures.ts";
import { connectLines, linksFor, prompt } from "./doors.ts";
import { type Asked, step } from "./run.ts";
import { type Mcp, mcpState, sizeWords, isoBlocks, wrote, type Wrote } from "./site.ts";
import { copyright, FOOT_LINKS, MAKER, TAGLINE } from "./foot.ts";
import { listTools } from "./tools.ts";
import { WorldFrame } from "./world-frame.ts";
import { worldDoc } from "./world.ts";
import { LANDS } from "./lands.ts";
import { READY } from "./worlds.ts";
import cityShot from "./levels/city.jpg";
import fishShot from "./levels/fish.jpg";
import spaceShot from "./levels/space.jpg";
import { galaxyAsks, preloadGalaxy, ShowGalaxy } from "./galaxyView.ts";
import { galaxyLock, lockLine, SIGN_IN_FIRST } from "./lock.ts";

export const PageMessage = UiSchema.TaggedEnum({
  ReceivedAgentCall: { call: Call },
  ClickedTry: { name: Schema.String },
  /** A new person's one tap: which land their world starts as, or "" to keep the desert. */
  ClickedLand: { name: Schema.String },
  ClickedUndo: {},
  ClickedReset: {},
  ClickedFull: {},
  ClickedLeaveLanding: {},
  CompletedReportPage: {},
  ChangedRelay: { online: Schema.Boolean },
  /** An agent was heard from, `ago` milliseconds before `now` (agent.ts): the MCP pill, and the artist is here. */
  Heard: { agent: Schema.NullOr(Schema.String), ago: Schema.Number, now: Schema.Number, live: Schema.NullOr(Schema.Boolean) },
  /** The agent's last MCP stream closed: it has gone. */
  Left: { now: Schema.Number },
  /** The clock, so the pill says when an agent has gone quiet. */
  Ticked: { now: Schema.Number },
  /** A world built while no page was open (a bot's build). */
  ArrivedBuilt: { page: Page },
  /** A line for the construction site (agent.ts). */
  Said: { text: Schema.String, bad: Schema.Boolean },
  ClickedPill: {},
  /** The construction site fills the window, or goes back to its card. */
  ClickedBig: {},
  /** Another example ask, now. */
  ClickedShuffle: {},
  /** Which artist the person says they have: its connect line shows. */
  PickedArtist: { name: Schema.String },
  /** The eye: show the room's secret link in the console, or hide it again. */
  ClickedReveal: {},
  TypedNote: { value: Schema.String },
  SubmittedNote: {},
  CompletedSendNote: {},
  /** What is waiting for the agent, and what a reply to it just took (agent.ts). */
  ChangedNote: { waiting: Schema.String, sent: Schema.String },
  ClickedCopy: { what: Schema.String, text: Schema.String },
  CompletedCopy: { what: Schema.String },
  FailedCopy: { what: Schema.String },
  /** An agent read the page, or the world's frame started, loaded or went wrong (agent.ts): the console's stage moves. */
  Saw: { what: Seen },
  ClickedExplain: {},
  ClickedCreate: {},
  CreatedWorld: { went: Schema.Literals(["here", "away", "off"]) },
  ClickedExportGif: {},
  ChangedGif: { busy: Schema.Boolean, says: Schema.String },
  CompletedExportGif: {},
  ClickedGalaxy: {},
  ClickedBack: {},
  /** The world was saved as made (MarkMade), or the server said no: the galaxy opens to a signed-in person. */
  MadeWorld: { made: Schema.Boolean },
});

/** "Create your world": sign in with eqosys, or open your world (account.ts). */
export const CreateWorld = Command.make("agentworld/CreateWorld", { args: { room: Schema.String } }, ({ room }) =>
  Effect.promise(() => import("./account.ts").then((a) => a.createWorld(room))).pipe(Effect.map((went) => PageMessage.CreatedWorld({ went }))));

/** Your AI's world loaded clean: save it on the server as made (POST /api/r/<room>/made, saved.ts), which opens the
 *  galaxy to a signed-in person (lock.ts) and lets the server hand it a plot. */
export const MarkMade = Command.make("agentworld/MarkMade", { args: { room: Schema.String, page: Page, signedIn: Schema.Boolean } }, ({ room, page, signedIn }) =>
  Effect.promise(() => fetch(`/api/r/${room}/made`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(page) }).then((r) => r.ok, () => false))
    .pipe(Effect.map((made) => {
      if (made) galaxyLock.why = lockLine(signedIn, true);
      if (made) void import("./account.ts").then((a) => a.worldBuilder());
      // Open now: claim the plot and build the galaxy hidden, a moment later, when the browser is idle.
      if (made && signedIn) setTimeout(() => void preloadGalaxy(), 600);
      return PageMessage.MadeWorld({ made });
    })));

/** Back from signing in (main.ts), the next step takes the focus: "first" as you arrive (Pick your land when it is up,
 *  else Copy, so one press copies), "copy" once your land is picked, "galaxy" once your world is made. A Command
 *  starts after its update has rendered, so the button is there. Only "first" moves the focus off something in use. */
export const FocusNext = Command.make("agentworld/FocusNext", { args: { step: Schema.Literals(["first", "copy", "galaxy"]) } }, ({ step }) =>
  Effect.sync(() => {
    const find = (selector: string) => document.querySelector<HTMLButtonElement>(selector);
    const at = document.activeElement, idle = !at || at === document.body, copy = find(".dock button.big");
    const to = step === "first" ? find(".pick [data-land]") ?? copy
      : step === "copy" ? idle && copy
      // On to the Galaxy tile only from Copy, or from nothing: never away from something else you were using.
      : (idle || at === copy) && find("[data-galaxy-tile].next");
    if (to) to.focus({ preventScroll: true });
  }).pipe(Effect.as(Component.noop)));

/** Record the world as a GIF (pictures.ts); how it goes comes back as ChangedGif. */
export const ExportGif = Command.make("agentworld/ExportGif", { args: { room: Schema.String } }, ({ room }) =>
  Effect.promise(() => exportGif(room)).pipe(Effect.as(PageMessage.CompletedExportGif())));

/** Leave a note for the agent, by the same command Cmd+K runs. */
export const SendNote = Command.make("agentworld/SendNote", { args: { text: Schema.String } }, ({ text }) =>
  Effect.promise(() => runCommand("page_send_note", { text }, "palette")).pipe(Effect.as(PageMessage.CompletedSendNote())));

/** Put text on the clipboard. */
export const CopyText = Command.make("agentworld/CopyText", { args: { what: Schema.String, text: Schema.String } }, ({ what, text }) =>
  Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(Effect.match({
    onSuccess: () => PageMessage.CompletedCopy({ what }),
    onFailure: () => PageMessage.FailedCopy({ what }),
  })));

/** One line of the thread: `n` keys it; `kind` is who: yours (`you`, or an ask you `copied`), the agent talking
 *  (`say`) or doing (`call`), or a line about one (`sub`). */
const Logged = Schema.Struct({ n: Schema.Number, kind: Schema.Literals(["you", "copied", "say", "call", "sub"]), tool: Schema.String, error: Schema.NullOr(Schema.String),
  wrote: Schema.Array(Schema.Struct({ path: Schema.String, bytes: Schema.Number, how: Schema.Literals(["new", "changed", "gone"]) })) });
type Logged = typeof Logged.Type;

/** Tell the agent (and page_read) what the page is now. */
export class ReportPage extends Command.Service<ReportPage>()("agentworld/ReportPage", {
  args: { call: Schema.Number, error: Schema.NullOr(Schema.String), page: Page },
  success: PageMessage,
  mode: "queue",
}) {
  static readonly layer = this.toLayer(Effect.gen(function* () {
    const agent = yield* Agent;
    return (r) => Effect.as(agent.report(r), PageMessage.CompletedReportPage());
  }));
}

const Model = Schema.Struct({
  page: Page, past: Schema.Array(Page), log: Schema.Array(Logged),
  /** The relay is connected: agents in a terminal can reach the page. */
  online: Schema.Boolean,
  /** The note box: what is typed, and what waits for the agent's next call. */
  draft: Schema.String, waiting: Schema.String,
  /** What the last copy button put on the clipboard ("failed: ..." when it couldn't). */
  copied: Schema.NullOr(Schema.String),
  /** Export GIF: running or not, and what it last said. */
  gif: Schema.Struct({ busy: Schema.Boolean, says: Schema.String }),
  /** The page alone, filling the window: the dock is put away (agents still reach it). */
  full: Schema.Boolean,
  /** The landing: a fresh room shows it until the agent's first change, or until the person skips it. */
  landing: Schema.Boolean,
  /** The landing's "How it's built" is open under it. */
  explain: Schema.Boolean,
  /** A new person said to keep the desert, so the land picker stays away. */
  picked: Schema.Boolean,
  /** How far the agent has got, for the console's stage: it is here, it asked, it wrote, the frame since its last load. */
  steps: Schema.Struct({ here: Schema.Boolean, asked: Schema.Boolean, wrote: Schema.Boolean, clean: Schema.Boolean, up: Schema.Boolean }),
  /** The agent's last page_status. */
  status: Schema.NullOr(Schema.String),
  /** Who connected (ArtistHere), or "Your agent" once a call comes with no hello first; null until then. */
  artist: Schema.NullOr(Schema.String),
  /** When an agent was last heard from, and the time now: the MCP pill. */
  mcpAt: Schema.NullOr(Schema.Number), now: Schema.Number,
  /** The agent holds its MCP stream open. */
  held: Schema.Boolean,
  /** The pill's card is open. */
  pill: Schema.Boolean,
  /** The construction site fills the window. */
  big: Schema.Boolean,
  /** The connect step to do next (1 or 2; 3 when both are copied), and the ask a copy is taking to the thread. */
  copyStep: Schema.Number, sending: Schema.NullOr(Schema.String),
  /** Which example ask shows (asks.ts), and when it last changed. */
  idea: Schema.Number, ideaAt: Schema.Number,
  /** The artist the person picked, for its connect line. */
  pick: Schema.String,
  /** The room's link shows in the console: only after the eye is pressed. */
  reveal: Schema.Boolean,
  /** Agent Galaxy: the dock drops away and the map takes the window (galaxyView.ts draws it). */
  galaxy: Schema.Boolean,
  /** The world is made (its AI's write loaded clean and the server keeps it): with a sign-in, the galaxy opens. */
  made: Schema.Boolean,
  /** MarkMade is out: a frame that loads again meanwhile doesn't send another. */
  marking: Schema.Boolean,
});
type Model = typeof Model.Type;

const holds = (page: Page, files: Page["files"]) =>
  Object.keys(page.files).length === Object.keys(files).length && Object.entries(files).every(([path, text]) => page.files[path] === text);
/** A world the page hands out (the starter desert, a ready-made one, a land): a person's click put it up, not their AI. */
const handedOut = (page: Page) => [starter, ...READY, ...LANDS].some((w) => holds(page, w.files));
/** Pick your land is up: a signed-in person whose world is still the untouched starter. */
const choosing = (who: string | null, m: Pick<Model, "page" | "picked" | "made">) => who !== null && !m.picked && !m.made && holds(m.page, starter.files);

/** `who`: the eqosys name this browser is signed in as (account.ts), or null. `made`: the server says this room's world is.
 *  `back`: the person just came back from signing in, so the next step takes the focus (FocusNext). */
const Props = Schema.Struct({ room: Schema.String, origin: Schema.String, initial: Page, full: Schema.Boolean, landing: Schema.Boolean, who: Schema.NullOr(Schema.String), made: Schema.Boolean, back: Schema.Boolean });

const Def = Html.component({ name: "ProfilePage", props: Props, model: Model, message: PageMessage });

/** The ready-made world on screen, if one is. */
const levelOn = (page: Page) => READY.find((w) => holds(page, w.files));
/** The asks that take turns: the level on screen has its own one first. */
const ideasFor = (page: Page): readonly string[] => { const on = levelOn(page); return on ? [on.ask, ...ASKS] : ASKS; };

const LOG = 40;
/** How long an example ask shows, and how far Shuffle jumps (prime to the library's size, so it reaches them all). */
const IDEA_MS = 10_000;
const SHUFFLE_BY = 37;
const GOT_NOTE = "your agent got your note";

/** `line` on top of the site's feed, numbered. */
const logged = (log: readonly Logged[], line: Omit<Logged, "n">) => [{ n: (log[0]?.n ?? 0) + 1, ...line }, ...log].slice(0, LOG);

/** Who asked for what: the agent's call, or a person's click (call 0, which no tool call waits on). */
const asked = (m: typeof PageMessage.Type): [number, string, Asked] | null => {
  switch (m._tag) {
    case "ClickedTry": {
      const w = READY.find((r) => r.name === m.name);
      return w ? [0, `loaded ${w.name}`, { _tag: "Load", files: w.files }] : null;
    }
    case "ClickedLand": {
      const l = LANDS.find((r) => r.name === m.name);
      return l ? [0, `loaded ${l.name}`, { _tag: "Load", files: l.files }] : null;
    }
    // A status is the agent's own words in the thread.
    case "ReceivedAgentCall": return [m.call.call, m.call.request._tag === "Status" ? m.call.request.text : m.call.tool, m.call.request];
    case "ClickedUndo": return [0, "undo", { _tag: "Undo" }];
    case "ClickedReset": return [0, "start over", { _tag: "Reset" }];
    default: return null;
  }
};


/** One button per ready-made world; the one on screen is pressed. */
const tryView = Def.fragment((h, on: string | undefined) => h.div.class("tries").attrs({ role: "group", "aria-label": "Try a world" }).children(
  ...READY.map((w) => h.button.key(w.name).attrs({ type: "button", "data-try": w.name, "aria-pressed": w.name === on ? "true" : "false" })
    .on("click", PageMessage.ClickedTry({ name: w.name })).children(w.name))));

// The landing: one screen over the night city (city.ts). The sign, the four parts it's made of, one line to copy,
// and four pictures of what that line does, in words a middle schooler reads at a glance.
const ICONS = {
  layers: ["m12 2 9 5-9 5-9-5 9-5Z", "m3 12 9 5 9-5", "m3 17 9 5 9-5"],
  plug: ["M12 22v-5", "M9 8V2", "M15 8V2", "M18 8v5a6 6 0 0 1-12 0V8Z"],
  box: ["M21 8 12 3 3 8v8l9 5 9-5Z", "m3 8 9 5 9-5", "M12 13v8"],
  zap: ["M13 2 3 14h9l-1 8 10-12h-9l1-8Z"],
  chat: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"],
  bot: ["M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z", "M12 8V4", "M9 13v2", "M15 13v2"],
  wrench: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z"],
  screen: ["M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z", "M8 21h8", "M12 17v4"],
  hourglass: ["M5 22h14", "M5 2h14", "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22", "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"],
  ask: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z", "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", "M12 17h.01"],
  code: ["m16 18 6-6-6-6", "m8 6-6 6 6 6"],
  max: ["M8 3H5a2 2 0 0 0-2 2v3", "M21 8V5a2 2 0 0 0-2-2h-3", "M3 16v3a2 2 0 0 0 2 2h3", "M16 21h3a2 2 0 0 0 2-2v-3"],
  min: ["M8 3v3a2 2 0 0 1-2 2H3", "M21 8h-3a2 2 0 0 1-2-2V3", "M3 16h3a2 2 0 0 1 2 2v3", "M16 21v-3a2 2 0 0 1 2-2h3"],
  swap: ["M8 3 4 7l4 4", "M4 7h16", "m16 21 4-4-4-4", "M20 17H4"],
  shuffle: ["m18 14 4 4-4 4", "m18 2 4 4-4 4", "M2 18h2a4 4 0 0 0 3.3-1.7l5.4-7.6A4 4 0 0 1 16 7h6", "M2 6h2a4 4 0 0 1 3.6 2.2", "M22 18h-6a4 4 0 0 1-3.3-1.8l-.4-.4"],
  info: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z", "M12 16v-4", "M12 8h.01"],
  sparkles: ["M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0Z"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
  copy: ["M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z", "M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"],
  check: ["M20 6 9 17l-5-5"],
  x: ["M18 6 6 18", "m6 6 12 12"],
  key: ["m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4", "m21 2-9.6 9.6", "M7.5 10a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"],
  undo: ["M3 7v6h6", "M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"],
  reset: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"],
  hill: ["m3 20 5-9 4 6 3-4 6 7Z", "M17 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z"],
  city: ["M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z", "M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2", "M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2", "M10 6h4", "M10 10h4", "M10 14h4", "M10 18h4"],
  orbit: ["M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "M19 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "M5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "M10.4 21.9a10 10 0 0 0 9.94-15.42", "M13.5 2.1a10 10 0 0 0-9.84 15.42"],
  fish: ["M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z", "M18 12v.5", "M16 17.93a9.77 9.77 0 0 1 0-11.86", "M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"],
  globe: ["M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0", "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20", "M2 12h20"],
  back: ["m12 19-7-7 7-7", "M19 12H5"],
  lock: ["M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z", "M7 11V7a5 5 0 0 1 10 0v4"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"],
  eyeOff: ["M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a13 13 0 0 1-1.7 2.7", "M6.6 6.6A13 13 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6", "M9.9 9.9a3 3 0 0 0 4.2 4.2", "m2 2 20 20"],
} as const;
type Icon = keyof typeof ICONS;

/** The four parts it's made of, and where to read about each (owner, 2026-11-29: they are the point). */
export const DOCS = {
  ui: "https://ui.effect.website/", webmcp: "https://webmachinelearning.github.io/webmcp/",
  artifacts: "https://developers.cloudflare.com/artifacts/", effect: "https://effect.website/",
} as const;
const out = (href: string) => ({ href, target: "_blank", rel: "noreferrer" });

const SIGNS: readonly (readonly [string, Icon, string, string])[] = [
  ["Effect UI", "layers", "cyan", DOCS.ui], ["WebMCP", "plug", "pink", DOCS.webmcp], ["Cloudflare Artifacts", "box", "amber", DOCS.artifacts], ["Effect", "zap", "violet", DOCS.effect],
];

/** On each screen, in a few words, what each part is doing right there. */
type Part = readonly [string, string, string];
const AT: Readonly<Record<Stage, readonly Part[]>> = {
  connect: [["Effect UI", "draws this card", DOCS.ui], ["WebMCP", "gives the page your tools", DOCS.webmcp], ["Artifacts", "will keep your world", DOCS.artifacts]],
  ask: [["Effect", "carries each call here", DOCS.effect], ["WebMCP", "has the same tools", DOCS.webmcp]],
  build: [["Effect UI", "redraws this live", DOCS.ui], ["Effect", "checks each write", DOCS.effect], ["Artifacts", "commits it", DOCS.artifacts]],
  made: [["Artifacts", "keeps every version", DOCS.artifacts], ["Effect UI", "runs this page", DOCS.ui]],
};
const creditsView = Def.fragment((h, parts: readonly Part[]) => h.p.class("credits").children(
  ...parts.map(([name, does, href]) => h.span.key(name).children(h.a.attrs(out(href)).children(name), ` ${does}`))));

/** How it's built, for whoever scrolls past the landing: one card per piece, its words and a small picture of the idea. */
type Show =
  | { kind: "door"; rows: readonly (readonly [boolean, string, string])[] }
  | { kind: "flow"; items: readonly (readonly [string, string])[]; loop?: boolean }
  | { kind: "data"; rows: readonly (readonly [string, string])[] }
  | { kind: "shelf"; items: readonly string[] };
const PIECES: readonly { c: string; tag: string; title: string; says: string; show: Show }[] = [
  { c: "pink", tag: "WebMCP · MCP", title: "The tools",
    says: `Your AI gets ${listTools().length} tools and uses them for you. There is nothing here for you to press.`,
    show: { kind: "data", rows: [["write", "puts a file in your world"], ["read", "reads a file back"], ["look", "checks for errors"], ["undo", "takes a change back"], ["reset", "starts over"], ["backdrop", "puts a page behind it"]] } },
  { c: "green", tag: "Sandbox", title: "The sealed frame",
    says: "The code your AI writes runs in a locked box. It can't use the network, read cookies or reach your computer.",
    show: { kind: "flow", items: [["index.html", "your AI wrote it"], ["Sealed frame", "scripts only"], ["Your world", "this tab"]] } },
  { c: "violet", tag: "Effect · Schema", title: "The bouncer",
    says: "The page checks every file before it lands. If one is wrong, your AI is told why and can fix it.",
    show: { kind: "door", rows: [[true, 'path: "world.js"', "let in"], [false, 'path: "../secrets"', "bounced: a file name like world.js"], [false, "text: 30 MB", "bounced: a file is 1,000,000 characters at most"]] } },
  { c: "cyan", tag: "Effect UI", title: "The screen",
    says: "Each change reloads your world right away, so you watch it being built. Undo takes a change back.",
    show: { kind: "flow", loop: true, items: [["Your files", ""], ["A write arrives", ""], ["Work out what's next", ""], ["Reload the frame", ""]] } },
  { c: "amber", tag: "Cloudflare", title: "Your room",
    says: "Your AI reaches this tab through a secret link. Anyone with the link can change your world, so keep it private.",
    show: { kind: "flow", items: [["Your AI", ""], ["Your room", "Cloudflare Worker"], ["Your world", "this tab"]] } },
  { c: "amber", tag: "Cloudflare Artifacts", title: "Kept for good",
    says: "Every change is kept in your room's own git repo, so it opens on any browser.",
    show: { kind: "shelf", items: ["your world", "your 3D character", "every version"] } },
];

const showView = Def.fragment((h, s: Show) => {
  switch (s.kind) {
    case "door": return h.div.class("l-show", "l-door").children(...s.rows.map(([ok, code, said]) => h.div.key(code).class(ok ? "in" : "out").children(h.code(code), h.b(said))));
    case "flow": return h.div.class("l-show", "l-flow").children(
      ...s.items.flatMap(([name, small], i) => [i > 0 && h.i.key(`a${i}`).attr("aria-hidden", "true"), h.span.key(name).children(name, small && h.small(small))]),
      s.loop === true && h.i.class("back").key("back").attr("aria-hidden", "true"));
    case "data": return h.pre.class("l-show", "l-data").children(h.code(s.rows.map(([k, v]) => `${k.padEnd(9)}${v}`).join("\n")));
    case "shelf": return h.div.class("l-show", "l-shelf").children(...s.items.map((k) => h.span.key(k).children(k)));
  }
});

const deepView = Def.fragment((h) => h.section.class("l-deep").attrs({ id: "how", "aria-label": "How it's built" }).children(
  h.header.class("l-deep-head").children(
    h.p.class("l-eyebrow").children("For the curious"),
    h.h2("How it's built"),
    h.p("You say ", h.q("make me a rainy city"), ". Here is what happens next, piece by piece."),
  ),
  ...PIECES.map((p) => h.article.class("l-piece", `c-${p.c}`).key(p.title).children(
    h.div.class("l-tell").children(h.span.class("l-ptag").children(p.tag), h.h3(p.title), h.p(p.says)),
    showView(h, p.show),
  )),
));
/** The links at the very bottom, under How it's built. */
const footView = Def.fragment((h) => h.footer.class("site-foot").children(
  h.p(TAGLINE),
  h.nav.children(...FOOT_LINKS.map(([text, href]) => h.a.key(href).attr("href", href).children(text))),
  h.span.children("created by ", h.a.attr("href", MAKER.href).children(MAKER.name), ` · ${copyright()}`),
));
/** The three things you do, the landing's pictures: five words or less each (owner, 2026-11-28). */
const STEPS: readonly (readonly [Icon, string, string])[] = [
  ["plug", "cyan", "Connect your agent"], ["chat", "amber", "Ask for your world"], ["globe", "pink", "Walk the galaxy"],
];

/** An icon as a CSS mask over its color (the view has no SVG elements): the paths drawn as a stroked SVG data URL. */
const maskOf = (name: Icon) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name].map((d) => `<path d="${d}"/>`).join("")}</svg>`)}")`;
const icon = Def.fragment((h, name: Icon) => h.i.class("l-i").attrs({ "aria-hidden": "true", style: `--icon:${maskOf(name)}` }));

/** The console's one thing to do now (owner, 2026-11-29: "we are the art studio, you bring the artist"): bring your
 *  artist (connect it over MCP: the gate), ask for your world, watch it build, then roam. */
export type Stage = "connect" | "ask" | "build" | "made";

/** Always there once you're in the studio, bottom right: is your agent's MCP connected? Press it for the line that
 *  connects, which reconnects any time. */
const pillView = Def.fragment((h, p: { state: Mcp; open: boolean; artist: string | null; held: boolean; mins: number | null; line: string; shown: string; copied: boolean }) => {
  const words = p.state === "on" ? "MCP: active" : p.state === "quiet" ? `MCP: last seen ${p.mins} min ago` : "MCP: not connected";
  const who = p.artist ?? "your agent";
  return h.div.class("mcp", p.state).children(
    p.open && h.div.class("mcp-card").attrs({ role: "group", "aria-label": "MCP connection" }).children(
      h.p(p.held ? `${who} is connected.` : p.state === "on" ? `Heard from ${who} just now.` : p.mins !== null ? `Nothing from ${who} for ${p.mins} min.` : "No agent is connected."),
      p.state !== "on" && h.p("Start your agent again in the same folder."),
      h.p.class("muted").children("This line reconnects any time:"),
      h.code(p.shown),
      h.button.attr("type", "button").class("mini-line").on("click", PageMessage.ClickedCopy({ what: "reconnect", text: p.line })).children(icon(h, p.copied ? "check" : "copy"), p.copied ? "Copied" : "Copy"),
    ),
    h.button.attr("type", "button").class("mcp-pill").attrs({ "data-mcp": p.state, "aria-expanded": p.open ? "true" : "false", title: "Your agent's connection" })
      .on("click", PageMessage.ClickedPill()).children(h.i.attr("aria-hidden", "true"), words),
  );
});

/** The world's files as a small isometric picture (site.ts): a block each, taller the bigger it is, with the biggest
 *  and the just written named under it. */
const filesView = Def.fragment((h, s: { files: { path: string; bytes: number }[]; log: readonly Logged[]; busy: boolean }) => {
  const last = s.log.find((l) => l.wrote.length > 0);
  const fresh = new Map((last?.wrote ?? []).map((w) => [w.path, last!.n]));
  const iso = isoBlocks(s.files.slice(0, 36));
  const named = [...s.files].sort((a, b) => Number(fresh.has(b.path)) - Number(fresh.has(a.path)) || b.bytes - a.bytes).slice(0, 5);
  return h.div.class("site", s.busy && "working").children(
    h.p.class("site-head").children(`${s.files.length} ${s.files.length === 1 ? "file" : "files"} · ${sizeWords(s.files.reduce((n, f) => n + f.bytes, 0))}`),
    h.div.class("iso").attrs({ role: "img", style: `height:${iso.height}px`, "aria-label": `Your world's files: ${s.files.map((f) => `${f.path} ${sizeWords(f.bytes)}`).join(", ")}` }).children(
      // A write keys its blocks anew, so each one it touched drops in again.
      ...iso.blocks.map((b) => h.span.key(`${b.path}:${fresh.get(b.path) ?? 0}`).class("block", fresh.has(b.path) && "new")
        .attrs({ style: `left:calc(50% + ${b.left}px);top:${b.top}px;z-index:${b.z};--tall:${b.tall}px`, title: `${b.path} · ${sizeWords(b.bytes)}` }).children(h.i(), h.i(), h.i()))),
    h.ul.class("iso-key").children(
      ...named.map((f) => h.li.key(f.path).class(fresh.has(f.path) && "new").children(`${f.path} ${sizeWords(f.bytes)}`)),
      s.files.length > named.length && h.li.key("more").children(`+${s.files.length - named.length} more`)),
  );
});

/** The thread, newest at the bottom (the list is reversed by style.css): your lines, then its replies. */
const threadView = Def.fragment((h, s: { log: readonly Logged[]; who: string }) => h.ol.class("feed").attrs({ "aria-label": "Your thread with your agent", "aria-live": "polite" }).children(
  ...s.log.map((l) => {
    const mine = l.kind === "you" || l.kind === "copied";
    return h.li.key(String(l.n)).class(`t-${l.kind}`, l.error !== null && "bad").children(
      l.kind !== "sub" && h.b.class("by").children(mine ? "you >" : `${s.who} >`),
      h.span.class("what").children(l.tool),
      l.kind === "copied" && h.small("copied: paste it in its chat"),
      ...l.wrote.slice(0, 6).map((w: Wrote) => h.span.key(w.path).class("wrote", w.how).children(`${w.how === "gone" ? "-" : w.how === "new" ? "+" : "~"} ${w.path}${w.how === "gone" ? "" : ` ${sizeWords(w.bytes)}`}`)),
      l.error !== null && l.error !== l.tool && h.span.class("why").children(l.error),
    );
  }),
  s.log.length === 0 && h.li.key("none").class("t-sub").children("Say something in its chat: what it says and does shows here."),
));
export const stageOf = (s: Model["steps"], made: boolean): Stage => (s.up || made ? "made" : s.wrote ? "build" : s.here ? "ask" : "connect");

/** A secret never shows until the person asks (owner, 2026-11-29: streamers show this page): the room in any line. */
export const masked = (text: string, room: string, reveal: boolean) => (reveal ? text : text.replaceAll(room, "••••••"));

/** Each agent: the line that connects it to this room, the command that starts it (`start` says it in words), what to
 *  do when it is already running, and how to get it. Claude Code and opencode keep the server with the folder the line
 *  ran in. None documents loading a newly added server into a running session, so the way is to restart and resume
 *  (code.claude.com/docs/en/mcp and /cli-usage, developers.openai.com/codex, opencode.ai/docs/mcp-servers and /cli).
 *  T3 Code runs Claude Code or Codex underneath; "Other" is any agent that can run curl, with the paste-in prompt. */
export const artistLines = (origin: string, room: string) => {
  const [claude, codex, opencode] = connectLines(linksFor(origin, room));
  return [
    { name: "Claude Code", line: claude!.text, run: "claude", start: "Start Claude Code in the same folder", get: "npm i -g @anthropic-ai/claude-code",
      running: "Type /exit, then run claude --continue in the same folder: your chat comes back with AgentWorld added." },
    { name: "Codex", line: codex!.text, run: "codex", start: "Start Codex", get: "npm i -g @openai/codex",
      running: "Type /quit, then run codex resume --last in the same folder: your chat comes back with AgentWorld added." },
    { name: "opencode", line: opencode!.text, run: "opencode", start: "Start opencode in the same folder", get: "npm i -g opencode-ai",
      running: "Quit it, then run opencode --continue in the same folder to pick your chat back up." },
    { name: "T3 Code", line: claude!.text, run: "claude", start: "Start the agent T3 Code runs", get: null,
      running: "Start a new session, so the Claude Code or Codex underneath loads AgentWorld." },
    { name: "Other", line: null, run: null, start: null, get: null,
      running: "Nothing to restart: paste the prompt into the chat you have open." },
  ] as const;
};

/** Your agent and AgentWorld, not yet joined: a dashed, unplugged wire. */
const linkView = Def.fragment((h, artist: string | null) => h.div.class("link").attrs({ role: "img", "aria-label": "Your agent isn't connected yet" }).children(
  h.div.class("node").children(h.span.class("disc").children(icon(h, "bot")), h.b(artist ?? "Your agent")),
  h.div.class("link-wire").children(h.span.class("plug").children(icon(h, "plug"))),
  h.div.class("node").children(h.span.class("disc").children(icon(h, "globe")), h.b("AgentWorld")),
));
/** Once connected: the same two, in a card half the size, in the pill's colour. */
const linkCard = Def.fragment((h, p: { artist: string | null; state: Mcp; mins: number }) => {
  const who = p.artist ?? "Your agent";
  const says = p.state === "on" ? `${who} is connected to AgentWorld` : p.state === "quiet" ? `${who} was last seen ${p.mins} min ago` : `${who} is not connected to AgentWorld`;
  return h.div.class("link-card", p.state).attrs({ role: "img", "aria-label": says }).children(
    icon(h, "bot"), h.b(who), icon(h, "swap"), h.b("AgentWorld"), icon(h, "globe"));
});

/** One of the asks (a level's own, then the examples), a new one every IDEA_MS or on Shuffle, to copy into the agent's chat. */
const ideaView = Def.fragment((h, p: { title: string; text: string; copied: boolean }) => h.section.class("idea").attr("aria-label", p.title).children(
  h.div.class("idea-head").children(
    h.h4(p.title),
    h.button.attr("type", "button").class("mini").attrs({ "aria-label": "Shuffle: another idea", title: "Another idea" }).on("click", PageMessage.ClickedShuffle()).children(icon(h, "shuffle")),
  ),
  h.p.class("idea-text").children(p.text),
  h.button.attr("type", "button").class("idea-copy").attr("aria-label", p.copied ? "Copied the idea" : "Copy the idea")
    .on("click", PageMessage.ClickedCopy({ what: "idea", text: p.text })).children(icon(h, p.copied ? "check" : "copy"), p.copied ? "Copied" : "Copy"),
));

/** What runs where, in three small badges, each a link to the plain-words page about your data. */
const FACTS: readonly (readonly [Icon, string, string])[] = [
  ["bot", "Runs on your AI plan", "/your-data#plan"],
  ["wrench", "Uses Agent World's tools", "/your-data#tools"],
  ["box", "Sends us your code", "/your-data#sent"],
];
const factsView = Def.fragment((h) => h.nav.class("facts").attr("aria-label", "Your data").children(
  ...FACTS.map(([i, says, href]) => h.a.key(href).attr("href", href).children(icon(h, i), says))));


/** The ready-made worlds as levels to look at: a photo of each (src/levels, shot from the world itself) and its name. */
const LEVELS: Readonly<Record<string, readonly [string, string]>> = { "Rainy city": [cityShot, "City"], "Solar system": [spaceShot, "Space"], "Fish tank": [fishShot, "Fish"] };
const levelCards = Def.fragment((h, on: string | undefined) => h.div.class("levels").attrs({ role: "group", "aria-label": "Choose a level to see" }).children(
  ...READY.map((w) => {
    const [shot, says] = LEVELS[w.name] ?? ["", w.name];
    return h.button.key(w.name).class("level").attrs({ type: "button", "data-try": w.name, "aria-label": w.name, title: w.name, "aria-pressed": w.name === on ? "true" : "false" })
      .on("click", PageMessage.ClickedTry({ name: w.name })).children(h.img.attrs({ src: shot, alt: "", width: "320", height: "200" }), h.b(says));
  })));

/** "Pick your land": two big buttons for a new person, and a small way to keep the desert. */
const PICTURES: Readonly<Record<string, Icon>> = { "Hill village": "hill", "Neon city": "city" };
const landPicker = Def.fragment((h) => h.div.class("pick").attrs({ role: "group", "aria-label": "Pick your land" }).children(
  h.b("Pick your land"),
  ...LANDS.map((l) => h.button.key(l.name).class("pick-land", l.name === "Neon city" ? "neon" : "hill").attrs({ type: "button", "data-land": l.name })
    .on("click", PageMessage.ClickedLand({ name: l.name })).children(icon(h, PICTURES[l.name] ?? "city"), l.name)),
  h.button.attr("type", "button").class("pick-keep").on("click", PageMessage.ClickedLand({ name: "" })).children("Keep the desert"),
));

/** Export GIF: its own button, which shows how far along it is. */
const exportButton = Def.fragment((h, gif: GifState) => h.button.attr("type", "button").class("tile", "export").disabled(gif.busy)
  .attrs({ "aria-label": gif.busy ? gif.says : "Export GIF", title: "Export GIF: three seconds of your world" })
  .on("click", PageMessage.ClickedExportGif()).children(icon(h, "download"), gif.busy ? gif.says.match(/\d+%/)?.[0] ?? "…" : "Save a GIF"));

// The landing: one screen over the night city (city.ts), no scrolling. The sign, the pitch, the three things you do
// as pictures, one bright button (Create your world), the ready-made worlds, and a small row: Skip to the page, How
// it's built (opens under it), Cmd+K. Connecting your AI waits in the console, where it is the next step.
const landingView = Def.fragment((h, explain: boolean, who: string | null) => h.div.class("l-wrap").children(
  h.section.class("landing").attr("aria-label", "Agent World").children(
    h.div.class("l-sign").attr("aria-hidden", "true").children("エージェント"),
    h.div.class("l-stage").children(
      h.h1.class("l-word").children("Agent World"),
      h.p.class("l-line").children("Your agent builds your world. Then you walk the galaxy everyone built."),
      h.div.class("l-signs").children(...SIGNS.map(([name, i, c, href]) => h.a.class("l-chip", `c-${c}`).key(name).attrs(out(href)).children(icon(h, i), name))),
      h.p.class("l-uses").children(h.a.attrs(out(DOCS.ui)).children("Effect UI"), " draws this page. ", h.a.attrs(out(DOCS.artifacts)).children("Artifacts"), " keeps every world."),
      h.ol.class("l-steps").attr("aria-label", "How it works").children(
        h.li.class("l-wire").key("wire").attr("aria-hidden", "true").children(h.i.class("l-spark")),
        ...STEPS.map(([i, c, says]) => h.li.class("l-step", `c-${c}`).key(says).children(h.span.class("l-dot").children(icon(h, i)), h.b(says)))),
      h.div.class("l-go-row").children(
        h.button.attr("type", "button").class("l-create", "bright").on("click", PageMessage.ClickedCreate())
          .children(icon(h, "sparkles"), "Create your world"),
        h.span.class("l-who").children(who ? `Signed in as ${who}` : "Free, with an eqosys sign-in"),
      ),
      h.div.class("l-try").children(h.span.class("l-alt").children("Or try one:"), tryView(h, undefined)),
      h.p.class("l-foot").children(
        h.button.attr("type", "button").class("l-skip").on("click", PageMessage.ClickedLeaveLanding()).children("Skip to the page"),
        h.button.attr("type", "button").class("l-skip").attrs({ "aria-expanded": explain ? "true" : "false", "aria-controls": "how" })
          .on("click", PageMessage.ClickedExplain()).children("How it's built"),
        h.a.class("l-skip").attr("href", "/about").children("About"),
        h.span.class("l-keys").children(h.kbd("Cmd"), h.kbd("K")),
      ),
    ),
  ),
  explain && deepView(h), explain && footView(h)));

export const ProfilePageNoDeps = Def.make({
  init: ($) => {
    const model = { page: $.props.initial, past: [], log: [], online: false, draft: "", waiting: "", copied: null, gif: { busy: false, says: "" }, full: $.props.full, landing: $.props.landing, galaxy: false, made: $.props.made,
      mcpAt: null, now: 0, held: false, pill: false, big: false,
      marking: false, explain: false, picked: false, steps: { here: false, asked: false, wrote: false, clean: true, up: false }, status: null, artist: null, pick: "Claude Code", reveal: false,
      copyStep: 1, sending: null, idea: 0, ideaAt: 0 };
    return $.props.back ? $.set(model).run(FocusNext.make({ step: lockLine($.props.who !== null, model.made) === null ? "galaxy" : "first" })) : model;
  },
  update: ($, message) => {
    switch (message._tag) {
      // With the room out of reach, nothing says the stream is still held; the room says again when it is back.
      case "ChangedRelay": return $.evolve({ online: message.online, held: message.online && $.model.held });
      case "Left": return $.evolve({ held: false, mcpAt: null, now: message.now });
      case "Heard": {
        const mcpAt = Math.max($.model.mcpAt ?? 0, message.now - message.ago);
        const artist = message.agent ?? $.model.artist;
        const held = message.live ?? $.model.held;
        // Heard a while ago (the page opened late): the pill says so, and the console still asks to connect.
        if (mcpState(mcpAt, message.now, held) !== "on") return $.evolve({ mcpAt, now: message.now, held, artist });
        // A call tells of itself too (ReceivedAgentCall); only a hello takes the landing down by itself.
        if (message.agent === null) return $.evolve({ mcpAt, now: message.now });
        return $.evolve({ mcpAt, now: message.now, held, artist, landing: false, steps: { ...$.model.steps, here: true } });
      }
      case "Ticked": {
        // A new idea every IDEA_MS once connected, so the first one is there to meet you; a "Copied" goes with the old one.
        if (stageOf($.model.steps, $.model.made) === "connect") return $.evolve({ now: message.now, ideaAt: message.now });
        if (message.now - $.model.ideaAt < IDEA_MS) return $.evolve({ now: message.now });
        return $.evolve({ now: message.now, ideaAt: message.now, idea: ($.model.idea + 1) % ideasFor($.model.page).length, copied: $.model.copied === "idea" ? null : $.model.copied });
      }
      case "ClickedShuffle": return $.evolve({ idea: ($.model.idea + SHUFFLE_BY) % ideasFor($.model.page).length, ideaAt: $.model.now, copied: $.model.copied === "idea" ? null : $.model.copied });
      case "ClickedPill": return $.evolve({ pill: !$.model.pill });
      case "ClickedBig": return $.evolve({ big: !$.model.big });
      case "Said": return $.evolve({ log: logged($.model.log, { kind: "sub", tool: message.text, error: message.bad ? message.text : null, wrote: [] }) });
      case "ArrivedBuilt": {
        const { model } = step($.model, { _tag: "Arrive", page: message.page });
        if (model === $.model) return $.model;
        return $.set({ ...model, landing: false, steps: { ...model.steps, here: true, wrote: true, clean: true },
          log: logged(model.log, { kind: "call", tool: "built while this page was closed", error: null, wrote: wrote($.model.page, model.page) }) })
          .run(ReportPage.make({ call: 0, error: null, page: model.page }));
      }
      case "PickedArtist": return $.evolve({ pick: message.name, copyStep: 1 });
      case "ClickedReveal": return $.evolve({ reveal: !$.model.reveal });
      case "TypedNote": return $.evolve({ draft: message.value });
      case "SubmittedNote": return $.model.draft.trim() ? $.set({ ...$.model, draft: "" }).run(SendNote.make({ text: $.model.draft })) : $.model;
      case "CompletedSendNote": return $.model;
      case "ChangedNote": {
        // A note left (here or from Cmd+K) is your line; the notes waiting are joined, so the new one is the tail.
        const was = $.model.waiting;
        const added = message.waiting && message.waiting !== was ? message.waiting.slice(was ? was.length + 3 : 0) : "";
        const log = added ? logged($.model.log, { kind: "you", tool: added, error: null, wrote: [] }) : $.model.log;
        return $.evolve({ waiting: message.waiting, log: message.sent ? logged(log, { kind: "sub", tool: `${GOT_NOTE} "${message.sent}"`, error: null, wrote: [] }) : log });
      }
      case "ClickedCopy": {
        const sending = message.what === "idea" ? message.text : null;
        return $.set({ ...$.model, sending }).run(CopyText.make({ what: message.what, text: message.text }));
      }
      case "CompletedCopy": {
        const { sending, copyStep, log } = $.model;
        // Copying a step moves the light on; copying an idea puts it in the thread, as what you are sending.
        const at = message.what === "line" || message.what === "prompt" ? Math.max(copyStep, 2) : message.what === "run" ? 3 : copyStep;
        const said = sending !== null && (log[0]?.kind !== "copied" || log[0].tool !== sending);
        return $.evolve({ copied: message.what, copyStep: at, sending: null, log: said ? logged(log, { kind: "copied", tool: sending, error: null, wrote: [] }) : log });
      }
      case "FailedCopy": return $.evolve({ copied: `failed: ${message.what}`, sending: null });
      case "ClickedFull": return $.evolve({ full: !$.model.full });
      case "ClickedLeaveLanding": return $.evolve({ landing: false });
      case "ClickedExplain": return $.evolve({ explain: !$.model.explain });
      case "ClickedCreate": return $.run(CreateWorld.make({ room: $.props.room }));
      case "ClickedLand": {
        if (message.name === "") return $.props.back && choosing($.props.who, $.model) ? $.evolve({ picked: true }).run(FocusNext.make({ step: "copy" })) : $.evolve({ picked: true });
        break;
      }
      // No eqosys to sign in with (local dev, or it is down): open the studio in this browser rather than look dead.
      case "CreatedWorld": return message.went === "away" ? $.model : $.evolve({ landing: false });
      case "Saw": {
        // The frame's word on its last load: up once it loaded with no error after the agent's write.
        const s = $.model.steps;
        switch (message.what) {
          case "read": return $.evolve({ landing: false, steps: { ...s, here: true } });
          case "start": return $.evolve({ steps: { ...s, clean: true, up: false } });
          case "error": return $.evolve({ steps: { ...s, clean: false, up: false } });
          case "loaded": {
            const steps = { ...s, up: s.wrote && s.clean };
            // Once at a time, and only for the AI's work: after Start over or Undo what loads may be the page's own.
            return steps.up && !$.model.made && !$.model.marking && !handedOut($.model.page)
              ? $.set({ ...$.model, steps, marking: true }).run(MarkMade.make({ room: $.props.room, page: $.model.page, signedIn: $.props.who !== null }))
              : $.evolve({ steps });
          }
        }
      }
      case "ClickedExportGif": return $.run(ExportGif.make({ room: $.props.room }));
      case "ChangedGif": return $.evolve({ gif: { busy: message.busy, says: message.says } });
      case "CompletedExportGif": return $.model;
      // Shut until the world is made: the tile's line says why (and Cmd+K and window.agentGalaxy say it too).
      case "ClickedGalaxy": {
        const why = lockLine($.props.who !== null, $.model.made);
        // Signed out, the locked tile is the way to sign in: the next step.
        if (why === SIGN_IN_FIRST) return $.run(CreateWorld.make({ room: $.props.room }));
        return why ? $.model : $.evolve({ galaxy: true, landing: false });
      }
      case "MadeWorld": {
        const done = $.evolve({ made: message.made, marking: false });
        return message.made && $.props.back && $.props.who !== null ? done.run(FocusNext.make({ step: "galaxy" })) : done;
      }
      case "ClickedBack": return $.evolve({ galaxy: false });
    }
    const a = asked(message);
    if (!a) return $.model;
    const [call, tool, r] = a;
    const { model, error } = step($.model, r);
    // The agent's first change that lands, or a world the person picks, takes the landing down.
    const landing = model.landing && !((call > 0 || r._tag === "Load") && error === null);
    // An agent's call says it is here; its page_status that it is asking; its first write or edit that lands that it is writing.
    const s = model.steps;
    const steps = call > 0 ? { ...s, here: true, asked: s.asked || r._tag === "Status", wrote: s.wrote || (["WriteFile", "EditFile", "Build", "EditWorld"].includes(r._tag) && error === null) } : s;
    const artist = model.artist ?? (call > 0 ? "Your agent" : null);
    // A status is the agent talking; its other calls are what it does; a person's click is your own line.
    const kind = call === 0 ? "you" : r._tag === "Status" ? "say" : "call";
    const next = $.set({ ...model, landing, steps, artist, log: logged(model.log, { kind, tool, error, wrote: wrote($.model.page, model.page) }) })
      .run(ReportPage.make({ call, error, page: model.page }));
    // The land picker was up and this change took it down: Copy is next.
    return $.props.back && choosing($.props.who, $.model) && !choosing($.props.who, model) ? next.run(FocusNext.make({ step: "copy" })) : next;
  },
  subscriptions: () => [
    Subscription.make("agent", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).calls; })).pipe(
      Stream.map((call) => PageMessage.ReceivedAgentCall({ call })))),
    Subscription.make("relay", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).online; })).pipe(
      Stream.changes, Stream.map((online) => PageMessage.ChangedRelay({ online })))),
    Subscription.make("heard", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).heard; })).pipe(
      Stream.map((h) => (h === "left" ? PageMessage.Left({ now: Date.now() }) : PageMessage.Heard({ ...h, now: Date.now() }))))),
    Subscription.make("built", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).built; })).pipe(
      Stream.map((page) => PageMessage.ArrivedBuilt({ page })))),
    Subscription.make("lines", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).lines; })).pipe(
      Stream.map((line) => PageMessage.Said(line)))),
    Subscription.make("clock", Stream.callback<number>((queue) => Effect.acquireRelease(
      Effect.sync(() => setInterval(() => Queue.offerUnsafe(queue, Date.now()), 5000)), (timer) => Effect.sync(() => clearInterval(timer)))).pipe(
      Stream.map((now) => PageMessage.Ticked({ now })))),
    Subscription.make("notes", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).notes; })).pipe(
      Stream.map((note) => PageMessage.ChangedNote(note)))),
    Subscription.make("seen", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).seen; })).pipe(
      Stream.map((what) => PageMessage.Saw({ what })))),
    Subscription.make("gif", Stream.callback<GifState>((queue) => Effect.acquireRelease(
      Effect.sync(() => watchGif((s) => Queue.offerUnsafe(queue, s))), (off) => Effect.sync(off))).pipe(
      Stream.map((s) => PageMessage.ChangedGif(s)))),
    // Cmd+K and window.agentGalaxy ask for the galaxy here, so every door goes through the same two messages.
    Subscription.make("galaxy", Stream.fromQueue(galaxyAsks).pipe(Stream.map((on) => (on ? PageMessage.ClickedGalaxy() : PageMessage.ClickedBack())))),
  ],
  view: (h, { page, past, log, online, draft, waiting, copied, gif, full, landing, galaxy, explain, steps, made, picked, artist, pick, reveal, mcpAt, now, held, pill, big, copyStep, idea }) => {
    const { room, origin, who } = h.props;
    const locked = lockLine(who !== null, made);
    // The map is drawn by galaxyView.ts in its own layer over the page, up for as long as this element is (its mount);
    // here only the way back.
    if (galaxy) return h.div.class("galaxy-mode").key("galaxy").attr("data-galaxy", "on").onMount(ShowGalaxy({ room })).children(
      h.button.attr("type", "button").class("galaxy-back").on("click", PageMessage.ClickedBack()).children(icon(h, "back"), "Back to my world"));
    if (landing) return landingView(h, explain, who);
    const on = levelOn(page), asks = ideasFor(page);
    const promptText = prompt(linksFor(origin, room));
    const artists = artistLines(origin, room);
    const sel = artists.find((a) => a.name === pick) ?? artists[0];
    const failed = [{ what: "prompt", text: promptText }, { what: "idea", text: asks[idea % asks.length]! }, { what: "line", text: sel.line ?? "" }, { what: "run", text: sel.run ?? "" }, { what: "get", text: sel.get ?? "" }]
      .concat({ what: "reconnect", text: sel.line ?? promptText }).find((c) => copied === `failed: ${c.what}`)?.text;
    const doc = worldDoc(page);
    // A signed-in person whose world is still the untouched starter: one tap says what it starts as.
    const choose = choosing(who, { page, picked, made });
    const stage = stageOf(steps, made);
    const copyIcon = (what: string) => icon(h, copied === what ? "check" : "copy");
    // The two steps while connecting: the next one to do is lit, with the one bright Copy; a done one goes quiet.
    const stepView = (n: 1 | 2, says: string, line: string | null, what: string | null, label: string | null, text = line ?? "") => {
      const state = n < copyStep ? "done" : n === copyStep && !choose ? "now" : "later";
      return h.li.class("step", state).key(`${sel.name}-${n}`).attrs({ "data-step": String(n), "aria-current": state === "now" ? "step" : "false" }).children(
        h.p.class("step-says").children(h.span.class("tp-mark").attr("aria-hidden", "true").children(state === "done" ? icon(h, "check") : String(n)), h.span(`Step ${n}. ${says}`)),
        n === 1 && line !== null && h.p.class("step-hint").children(`Seeing "already exists"? Past you already did this. Skip to Step 2.`),
        (line !== null || what !== null) && h.div.class("term-pic").children(
          h.div.class("tp-bar").attr("aria-hidden", "true").children(h.i(), h.i(), h.i()),
          h.p.class("tp-line").children(
            line !== null && h.code(masked(line, room, reveal)),
            what !== null && h.button.attr("type", "button").class("big", state !== "now" && "quiet").attr("aria-label", copied === what ? `Copied: ${label}` : label!)
              .on("click", PageMessage.ClickedCopy({ what, text })).children(copyIcon(what), copied === what ? "Copied" : "Copy")),
        ),
      );
    };
    // Only when the clipboard says no is there a line to read: the one to select by hand (the person asked to copy it).
    const byHand = failed !== undefined && h.p.class("by-hand").attr("role", "alert").children("Select and copy:", h.code(failed));
    const title = h.h2.children(h.span.class("t-dot", "live", online && "on").attrs({ role: "img", "aria-label": online ? "AgentWorld is open" : "Opening AgentWorld" }), "agentworld",
      h.span.class("t-path").children(` ~/r/${masked(room, room, reveal)}`));
    const eye = h.button.attr("type", "button").class("eye").attrs({ "aria-pressed": reveal ? "true" : "false", "aria-label": reveal ? "Hide the secret link" : "Show the secret link", title: "Your room's link is its key: hidden while you stream" })
      .on("click", PageMessage.ClickedReveal()).children(icon(h, reveal ? "eyeOff" : "eye"));
    const hide = h.button.attr("type", "button").class("hide").attr("title", "Put the console away to see your world").on("click", PageMessage.ClickedFull()).children("Hide");
    const galaxyTile = (extra?: string) => h.button.attr("type", "button").class("tile", extra, locked ? "locked" : "next").attrs({ "data-galaxy-tile": "", "aria-label": locked ? `Agent Galaxy: ${locked}` : "Agent Galaxy", title: locked ?? "Roam: your land next to everyone's" }).attr("aria-disabled", locked ? "true" : undefined)
      .on("click", PageMessage.ClickedGalaxy()).children(icon(h, locked ? "lock" : "globe"), "Roam");
    const lockView = h.p.class("lock-line").attr("data-galaxy-lock", locked ?? "").children(icon(h, "lock"), locked ?? "");
    const lastError = log.find((l) => l.kind === "call" || l.kind === "say" || l.error !== null)?.error ?? null;
    const mcp = mcpState(mcpAt, now, held);
    const mins = mcpAt === null ? 0 : Math.round((now - mcpAt) / 60_000);
    const connectText = sel.line ?? promptText;
    const files = stage !== "connect" && filesView(h, { files: listing(page), log, busy: stage === "build" && mcp === "on" });
    const gotNote = log.find((l) => l.kind === "sub" && l.tool.startsWith(GOT_NOTE))?.tool;
    // The thread with your agent: what you send as your lines, what it says and does as its replies, and the input line.
    const thread = stage !== "connect" && h.div.class("thread").key("thread").children(
      threadView(h, { log, who: artist ?? "Your agent" }),
      h.form.class("note").key("note").on("submit", PageMessage.SubmittedNote()).children(
        h.span.class("prompt-mark").attr("aria-hidden", "true").children("you >"),
        h.input.attrs({ "aria-label": "A note to your agent", placeholder: "Send your agent a note", maxlength: String(NOTE_MAX), autocomplete: "off" })
          .value(draft).on("input", ({ value }) => PageMessage.TypedNote({ value })),
        h.button.attr("type", "submit").children("Send"),
      ),
      (waiting || gotNote) && h.p.class("note-says").key("note-says").attr("role", "status").children(
        waiting ? `Waiting for its next step: "${waiting}"` : `Your agent got your note${gotNote!.slice(GOT_NOTE.length)}`),
    );
    const acts = h.div.class("tiles", "acts").children(
      h.button.attr("type", "button").class("tile").attr("aria-label", "Undo").disabled(past.length === 0).on("click", PageMessage.ClickedUndo()).children(icon(h, "undo"), "Undo"),
      h.button.attr("type", "button").class("tile").attrs({ "aria-label": "Start over", title: "Start over" }).on("click", PageMessage.ClickedReset()).children(icon(h, "reset"), "Reset"),
      exportButton(h, gif),
      stage !== "made" && galaxyTile(),
    );
    return h.div.class("shell", full && "full").children(
      // Someone's codeSplitter page behind everything: its own sandbox (opaque origin, scripts only), no referrer.
      page.backdrop && h.iframe.class("backdrop").key(`bd-${page.backdrop}`).attrs({
        src: backdropUrl(page.backdrop), sandbox: "allow-scripts", referrerpolicy: "no-referrer", title: `@${page.backdrop}'s codeSplitter page`, "aria-hidden": "true", tabindex: "-1",
      }),
      h.main.class("page", page.backdrop && "over").children(
        // The world the agent wrote, sealed: scripts run in an opaque origin, with no reach into this page.
        WorldFrame(h).room(room).doc(doc),
        // Put away (Hide, or ?full on the link), the console leaves one small button to bring it back.
        full && h.button.attr("type", "button").class("full-toggle").attr("title", "Show the console").on("click", PageMessage.ClickedFull()).children("Show"),
      ),
      choose && landPicker(h),
      // The console, over the world until Hide puts it away: one stage at a time, as pictures (owner, 2026-11-29).
      // Bring your artist (the gate: its MCP line, a peek at what it can make), connected (ideas to say), building
      // (small, so you watch), made (roam). Once connected the console is a terminal window you drag by its title bar
      // (drag.ts). The room's link never shows unless the eye is pressed.
      !full && h.aside.class("dock", stage !== "connect" && "slim", big && stage !== "connect" && "terminal").attrs({ "aria-label": "Console", "data-stage": stage }).children(
        stage === "connect" ? h.div.class("dock-head").key("head").children(title, h.div.class("head-btns").children(eye, hide))
          : h.div.class("dock-head", "term-bar").key("term-bar").attrs({ role: "group", tabindex: "0", "aria-label": "Console title bar: drag it, or move the console with the arrow keys" })
            .onMount(DragConsole({ room })).children(
              h.span.class("tp-bar").attr("aria-hidden", "true").children(h.i(), h.i(), h.i()),
              title,
              h.div.class("head-btns").children(
                h.button.attr("type", "button").class("big-toggle").attrs({ "aria-pressed": big ? "true" : "false", "aria-label": big ? "Back to the card" : "Full screen terminal", title: big ? "Back to the card" : "Full screen terminal" })
                  .on("click", PageMessage.ClickedBig()).children(icon(h, big ? "min" : "max")),
                eye, hide),
            ),
        h.div.class("stage-body").children(
          stage === "connect" && h.section.class("stage").attr("aria-label", "Connect your agent").children(
            h.h3.class("stage-title").children("Connect your agent"),
            linkView(h, null),
            h.p.class("not-yet").attr("role", "status").children("Not connected"),
            h.div.class("picker").attrs({ role: "group", "aria-label": "Your agent" }).children(
              ...artists.map((a) => h.button.attr("type", "button").key(a.name).attrs({ "aria-pressed": a.name === sel.name ? "true" : "false", "data-artist": a.name })
                .on("click", PageMessage.PickedArtist({ name: a.name })).children(a.name))),
            h.ol.class("steps").attr("aria-label", `Two steps for ${sel.name}`).children(
              sel.line !== null ? stepView(1, "Add AgentWorld: run this in a terminal", sel.line, "line", "Copy the mcp add line")
                : stepView(1, "Copy the prompt (any agent that can run curl)", null, "prompt", "Copy the prompt", promptText),
              sel.line !== null ? stepView(2, sel.start, sel.run, "run", "Copy the start command")
                : stepView(2, "Paste it into your agent's chat", null, null, null)),
            h.p.class("running").children("Refreshed the page? If your agent is still running, just keep chatting."),
            h.p.class("running").children(h.b("Already running? "), sel.running),
            byHand,
            sel.get !== null && h.p.class("no-artist").children(h.span("No agent yet?"), h.code(sel.get),
              h.button.attr("type", "button").class("mini").attrs({ "aria-label": "Copy the install line" }).on("click", PageMessage.ClickedCopy({ what: "get", text: sel.get })).children(copyIcon("get"))),
            // A peek at what an agent makes here, until yours connects: a level replaces the world (Undo brings it back).
            h.div.class("tease").children(icon(h, "eye"), levelCards(h, on?.name)),
            factsView(h),
            h.div.class("tiles", "acts", "solo").children(galaxyTile()),
            creditsView(h, AT.connect),
          ),
          stage === "ask" && h.section.class("stage", "on").attr("aria-label", "Connected").children(
            linkCard(h, { artist, state: mcp, mins }),
            byHand,
            thread,
            ideaView(h, { title: "Try one of these", text: asks[idea % asks.length]!, copied: copied === "idea" }),
            files,
          ),
          stage === "build" && h.section.class("stage", "busy").attr("aria-label", "Building").children(
            linkCard(h, { artist, state: mcp, mins }),
            !steps.clean && h.p.class("oops").attr("role", "alert").children(icon(h, "info"), lastError ?? "Your agent is fixing an error"),
            byHand,
            thread,
            ideaView(h, { title: "Ideas", text: asks[idea % asks.length]!, copied: copied === "idea" }),
            files,
          ),
          stage === "made" && h.section.class("stage", "won").attr("aria-label", "Your world is made").children(
            linkCard(h, { artist, state: mcp, mins }),
            h.p.class("badge").children(icon(h, "sparkles"), "World builder"),
            galaxyTile("big-tile"),
            locked && lockView,
            thread,
            files,
          ),
          stage !== "connect" && acts,
          stage !== "made" && stage !== "connect" && locked && lockView,
          stage !== "connect" && creditsView(h, AT[stage]),
          !gif.busy && gif.says !== "" && h.p.class("muted").attr("role", "status").children(gif.says),
        ),
      ),
      pillView(h, { state: mcp, open: pill, artist, held, mins: mcpAt === null ? null : mins, line: connectText, shown: masked(sel.line ?? "The prompt for any agent (Copy)", room, reveal), copied: copied === "reconnect" }),
    );
  },
});

export const ProfilePage = ProfilePageNoDeps.pipe(Component.provide(ReportPage.layer));
