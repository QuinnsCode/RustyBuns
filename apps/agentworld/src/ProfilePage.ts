// The page as one Effect UI component: a Model (the world's files, what they were before each change, the agent's
// last calls), messages for what happened (an agent called a tool, a person clicked undo or start over), and a view:
// the world in its sealed frame (world.ts) with the console over it, and the landing before it.
// Every change, the agent's or a person's, goes through `update` and ends by reporting the page (ReportPage), which
// answers the agent's waiting tool call and keeps page_read current. The console is one screen per state of flow.ts:
// paste the line, wait for Claude, tell it what you want, watch it build, roam, or start your agent again.
import { Command, Component, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Queue, Schema, Stream } from "effect";
import { runCommand } from "@rustybuns/util/commands";
import { Agent, Call, savedKey, Seen } from "./agent.ts";
import { NOTE_MAX } from "./answers.ts";
import { ASKS } from "./asks.ts";
import { DragConsole } from "./dragMount.ts";
import { backdropUrl, listing, Page, starter } from "./page.ts";
import { exportGif, type GifState, shareView, watchGif } from "./pictures.ts";
import { CLAUDE_INSTALL, claudeStart, linksFor, prompt } from "./doors.ts";
import { connectCheck } from "./connect.ts";
import { CLAUDE_LINE_LANDS, cloneLines, GET_GIT, repointLines, shownClone, WE_INSTALL_NOTHING, WHAT_LANDS } from "./folderWords.ts";
import * as flows from "./flow.ts";
import { type Asked, step } from "./run.ts";
import { doing, sizeWords, isoBlocks, wrote, type Wrote } from "./site.ts";
import { CONTACT, copyright, FOOT_LINKS, MAKER, TAGLINE } from "./foot.ts";
import { listTools, newRoom, TAB } from "./tools.ts";
import { WorldFrame } from "./world-frame.ts";
import { worldDoc } from "./world.ts";
import { LANDS } from "./lands.ts";
import { READY } from "./worlds.ts";
import { galaxyAsks, preloadGalaxy, ShowGalaxy } from "./galaxyView.ts";
import { galaxyLock, lockLine, SIGN_IN_FIRST } from "./lock.ts";
import { countParts, type Part as KitPart } from "./parts.ts";

/** A person's Undo or Start over from Cmd+K (main.ts), for a made world whose console has neither button: the buttons' own messages. */
export const consoleAsks = Effect.runSync(Queue.unbounded<"undo" | "reset" | "talk">());

/** Where connecting stands, as the connect check says (connect.ts). */
const Verdict = Schema.Literals(["room", "line", "ok"]);
/** How often "Not connected yet?" asks the room again. */
const CHECK_MS = 10_000;

export const PageMessage = UiSchema.TaggedEnum({
  ReceivedAgentCall: { call: Call },
  ClickedTry: { name: Schema.String },
  /** A new person's one tap: which land their world starts as, or "" to keep the desert. */
  ClickedLand: { name: Schema.String },
  ClickedUndo: {},
  ClickedReset: {},
  ClickedFull: {},
  /** Someone in the world started to speak to the visitor (the kit's `talk`). */
  TalkBegan: {},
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
  ArrivedBuilt: { call: Schema.Number, page: Page },
  /** A line for the construction site (agent.ts). */
  Said: { text: Schema.String, bad: Schema.Boolean },
  ClickedPill: {},
  /** The construction site fills the window, or goes back to its card. */
  ClickedBig: {},
  /** Another example ask, now. */
  ClickedShuffle: {},
  /** "Using another agent?": the agent folder shows, or goes. */
  ClickedOther: {},
  /** "What lands on my computer?", or "Chat-only agent", opens or closes. */
  ClickedFold: { which: Schema.Literals(["lands", "chat"]) },
  /** New key: the folder's old key stops working. */
  ClickedNewKey: {},
  /** The server's answer about the agent folder (account.ts agentFolder). */
  GotFolder: { clone: Schema.NullOr(Schema.String), error: Schema.NullOr(Schema.String), rekeyed: Schema.Boolean },
  /** The eye: show the room's secret link in the console, or hide it again. */
  ClickedReveal: {},
  TypedNote: { value: Schema.String },
  SubmittedNote: {},
  CompletedSendNote: {},
  /** What is waiting for the agent, and what a reply to it just took (agent.ts). */
  ChangedNote: { waiting: Schema.String, sent: Schema.String },
  ClickedCopy: { what: Schema.String, text: Schema.String },
  CompletedCopy: { what: Schema.String },
  /** A pressed Copy button comes back. */
  CooledCopy: { what: Schema.String },
  FailedCopy: { what: Schema.String },
  /** An agent read the page, or the world's frame started, loaded or went wrong (agent.ts): the console's stage moves. */
  Saw: { what: Seen },
  ClickedExplain: {},
  ClickedCreate: {},
  CreatedWorld: { went: Schema.Literals(["here", "away", "off"]) },
  ClickedExportGif: {},
  ClickedShare: {},
  ChangedGif: { busy: Schema.Boolean, says: Schema.String },
  CompletedExportGif: {},
  ClickedGalaxy: {},
  ClickedBack: {},
  /** The connect check came back (CheckConnect). */
  Checked: { verdict: Verdict },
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

/** Your agent folder's clone link, made the first time; `rekey`: New key (account.ts, folder.ts on the server). */
export const FetchFolder = Command.make("agentworld/FetchFolder", { args: { rekey: Schema.Boolean } }, ({ rekey }) =>
  Effect.promise(() => import("./account.ts").then((a) => a.agentFolder(rekey))).pipe(Effect.map((got) =>
    PageMessage.GotFolder("clone" in got ? { clone: got.clone, error: null, rekeyed: rekey } : { clone: null, error: got.error, rekeyed: false }))));

/** "Not connected yet?" asks the room which steps it has heard since the line was copied `within` ms ago (connect.ts). */
export const CheckConnect = Command.make("agentworld/CheckConnect", { args: { room: Schema.String, within: Schema.Number } }, ({ room, within }) =>
  connectCheck(room, within).pipe(Effect.map((verdict) => PageMessage.Checked({ verdict }))));

/** Back from signing in (main.ts), the next step takes the focus: "first" as you arrive (Copy, so one press copies),
 *  "ask" once your land is picked (the idea's Copy), "galaxy" once your world is made. A Command starts after its
 *  update has rendered, so the button is there. */
export const FocusNext = Command.make("agentworld/FocusNext", { args: { step: Schema.Literals(["first", "ask", "galaxy"]) } }, ({ step }) =>
  Effect.sync(() => {
    const find = (selector: string) => document.querySelector<HTMLButtonElement>(selector);
    const at = document.activeElement, idle = !at || at === document.body, copy = find(".dock button.big");
    const to = step === "first" ? copy
      : step === "ask" ? find(".dock .idea-copy")
      // On to the Galaxy tile only from Copy, or from nothing: never away from something else you were using.
      : (idle || at === copy) && find("[data-galaxy-tile].next");
    if (to) to.focus({ preventScroll: true });
  }).pipe(Effect.as(Component.noop)));

/** A ready-made world tried from a signed-in person's landing: this tab moves to a new room holding it, so their own
 *  saved world is never replaced (main.ts opens the tab's room at /world). */
export const TryElsewhere = Command.make("agentworld/TryElsewhere", { args: { name: Schema.String } }, ({ name }) =>
  Effect.sync(() => {
    const w = READY.find((r) => r.name === name);
    if (!w) return;
    const room = newRoom();
    try { localStorage.setItem(savedKey(room), JSON.stringify({ files: w.files })); sessionStorage.setItem(TAB, room); } catch { return; }
    location.assign("/world");
  }).pipe(Effect.as(Component.noop)));

/** Record the world as a GIF (pictures.ts); how it goes comes back as ChangedGif. */
export const ExportGif = Command.make("agentworld/ExportGif", { args: { room: Schema.String } }, ({ room }) =>
  Effect.promise(() => exportGif(room)).pipe(Effect.as(PageMessage.CompletedExportGif())));

/** Copy the view link (pictures.ts); how it went shows where Export GIF's does. */
export const ShareView = Command.make("agentworld/ShareView", { args: { room: Schema.String } }, ({ room }) =>
  Effect.promise(() => shareView(room)).pipe(Effect.as(PageMessage.CompletedExportGif())));

/** Leave a note for the agent, by the same command Cmd+K runs. */
export const SendNote = Command.make("agentworld/SendNote", { args: { text: Schema.String } }, ({ text }) =>
  Effect.promise(() => runCommand("page_send_note", { text }, "palette")).pipe(Effect.as(PageMessage.CompletedSendNote())));

/** Put text on the clipboard. */
export const CopyText = Command.make("agentworld/CopyText", { args: { what: Schema.String, text: Schema.String } }, ({ what, text }) =>
  Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(Effect.match({
    onSuccess: () => PageMessage.CompletedCopy({ what }),
    onFailure: () => PageMessage.FailedCopy({ what }),
  })));

/** How long a pressed Copy button stays greyed with its check. */
const COPY_MS = 2000;
export const CoolCopy = Command.make("agentworld/CoolCopy", { args: { what: Schema.String } }, ({ what }) =>
  Effect.sleep(COPY_MS).pipe(Effect.as(PageMessage.CooledCopy({ what }))));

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
  /** The Copy button just pressed, until it comes back ("failed: ..." when the clipboard said no). */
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
  /** Where the person is (flow.ts): the console's screen, the MCP pill, the card and the help all read it. */
  flow: Schema.Struct({ state: Schema.Literals(["need-agent", "waiting", "help", "connected", "building", "made", "lost"]),
    world: Schema.Literals(["none", "building", "made"]), via: Schema.NullOr(Schema.Literals(["line", "folder", "prompt"])), agent: Schema.NullOr(Schema.String),
    at: Schema.NullOr(Schema.Number), now: Schema.Number, held: Schema.Boolean, since: Schema.NullOr(Schema.Number), clean: Schema.Boolean }),
  /** The caption over the world: what the agent is doing now, from its last page_status or the file it just wrote, and
   *  when (the flow's clock), so it goes once the agent has been quiet for CAPTION_MS. */
  caption: Schema.NullOr(Schema.Struct({ text: Schema.String, at: Schema.Number })),
  /** The pill's card is open. */
  pill: Schema.Boolean,
  /** The construction site fills the window. */
  big: Schema.Boolean,
  /** The ask a copy is taking to the thread. */
  sending: Schema.NullOr(Schema.String),
  /** Which example ask shows (asks.ts), and when it last changed. */
  idea: Schema.Number, ideaAt: Schema.Number,
  /** "Using another agent?" is open. */
  other: Schema.Boolean,
  /** The agent folder: its clone link once the server gave it, what went wrong, a request out, New key just pressed,
   *  and which fold is open. */
  folder: Schema.Struct({ clone: Schema.NullOr(Schema.String), says: Schema.NullOr(Schema.String), busy: Schema.Boolean, rekeyed: Schema.Boolean,
    lands: Schema.Boolean, chat: Schema.Boolean }),
  /** The room's link shows in the console: only after the eye is pressed. */
  reveal: Schema.Boolean,
  /** Agent Galaxy: the dock drops away and the map takes the window (galaxyView.ts draws it). */
  galaxy: Schema.Boolean,
  /** The world is made (its AI's write loaded clean and the server keeps it): with a sign-in, the galaxy opens. */
  made: Schema.Boolean,
  /** MarkMade is out: a frame that loads again meanwhile doesn't send another. */
  marking: Schema.Boolean,
  /** What the connect check last said on "Not connected yet?" (connect.ts), and when it was last asked. */
  checked: Schema.NullOr(Verdict), checkAt: Schema.Number,
});
type Model = typeof Model.Type;

const holds = (page: Page, files: Page["files"]) =>
  Object.keys(page.files).length === Object.keys(files).length && Object.entries(files).every(([path, text]) => page.files[path] === text);
/** A world the page hands out (the starter desert, a ready-made one, a land): a person's click put it up, not their AI. */
const handedOut = (page: Page) => [starter, ...READY, ...LANDS].some((w) => holds(page, w.files));
/** Pick your land is up: a signed-in person whose world is still the untouched starter. */
const choosing = (who: string | null, m: Pick<Model, "page" | "picked" | "made">) => who !== null && !m.picked && !m.made && holds(m.page, starter.files);

/** `who`: the eqosys name this browser is signed in as (account.ts), or null. `made`: the server says this room's world is.
 *  `mine`: this room is the signed-in person's own world, so the landing has a My world button that opens it.
 *  `back`: the person just came back from signing in, so the next step takes the focus (FocusNext). */
const Props = Schema.Struct({ room: Schema.String, origin: Schema.String, initial: Page, full: Schema.Boolean, landing: Schema.Boolean, who: Schema.NullOr(Schema.String), made: Schema.Boolean, back: Schema.Boolean, mine: Schema.Boolean });

const Def = Html.component({ name: "ProfilePage", props: Props, model: Model, message: PageMessage });

/** The ready-made world on screen, if one is. */
const levelOn = (page: Page) => READY.find((w) => holds(page, w.files));
/** The asks that take turns: the level on screen has its own one first. */
const ideasFor = (page: Page): readonly string[] => { const on = levelOn(page); return on ? [on.ask, ...ASKS] : ASKS; };

const LOG = 40;
const WRITES: readonly string[] = ["WriteFile", "EditFile", "Build", "EditWorld"];
/** Copying a line that connects (even by hand, when the clipboard says no) starts the wait. */
const copiedFlow = (flow: flows.Flow, what: string) => (what === "line" || what === "folder" || what === "prompt" ? flows.next(flow, { type: "copied", via: what }) : flow);
/** How long an example ask shows, and how far Shuffle jumps (prime to the library's size, so it reaches them all). */
const IDEA_MS = 10_000;
const SHUFFLE_BY = 37;
const GOT_NOTE = "your agent got your note";
/** How long the caption stays after the agent's last step: long enough to read, gone once it has gone quiet. */
const CAPTION_MS = 45_000;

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


/** One button per ready-made world. */
const tryView = Def.fragment((h) => h.div.class("tries").attrs({ role: "group", "aria-label": "Try a world" }).children(
  ...READY.map((w) => h.button.key(w.name).attrs({ type: "button", "data-try": w.name }).on("click", PageMessage.ClickedTry({ name: w.name })).children(w.name))));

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
  share: ["M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", "m16 6-4-4-4 4", "M12 2v13"],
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
  house: ["M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8", "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  tree: ["m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z", "M12 22v-3"],
  sprout: ["M7 20h10", "M10 20c5.5-2.5.8-6.4 3-10", "M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z", "M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"],
  mountain: ["m8 3 4 8 5-5 5 15H2L8 3z"],
  leaf: ["M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z", "M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"],
  flower: ["M12 7.5a4.5 4.5 0 1 1 4.5 4.5M12 7.5A4.5 4.5 0 1 0 7.5 12M12 7.5V9m-4.5 3a4.5 4.5 0 1 0 4.5 4.5M7.5 12H9m7.5 0a4.5 4.5 0 1 1-4.5 4.5m4.5-4.5H15m-3 4.5V15", "M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
  plane: ["M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"],
  bulb: ["M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", "M9 18h6", "M10 22h4"],
  waves: ["M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1", "M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1", "M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"],
  route: ["M3 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0", "M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15", "M15 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
  grid: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z", "M3 9h18", "M3 15h18", "M9 3v18", "M15 3v18"],
  signpost: ["M12 13v8", "M12 3v3", "M18 6a2 2 0 0 1 1.387.56l2.307 2.22a1 1 0 0 1 0 1.44l-2.307 2.22A2 2 0 0 1 18 13H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z"],
  bird: ["M16 7h.01", "M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20", "m20 7 2 .5-2 .5", "M10 18v3", "M14 17.75V21", "M7 18a6 6 0 0 0 3.84-10.61"],
  cloud: ["M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"],
  pencil: ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"],
  eyeOff: ["M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a13 13 0 0 1-1.7 2.7", "M6.6 6.6A13 13 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6", "M9.9 9.9a3 3 0 0 0 4.2 4.2", "m2 2 20 20"],
  // The kit's placed parts and scatters (Lucide where it has one, else drawn in its style).
  castle: ["M22 20v-9H2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2Z", "M18 11V4H6v7", "M15 22v-4a3 3 0 0 0-6 0v4", "M22 11V9", "M2 11V9", "M6 4V2", "M18 4V2", "M10 4V2", "M14 4V2"],
  warehouse: ["M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11", "M22 19V8.35a2 2 0 0 0-1.26-1.86l-8-3.2a2 2 0 0 0-1.48 0l-8 3.2A2 2 0 0 0 2 8.35V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2Z", "M6 13h12", "M6 17h12"],
  tent: ["M3.5 21 14 3", "M20.5 21 10 3", "M15.5 21 12 15l-3.5 6", "M2 21h20"],
  fan: ["M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z", "M12 12v.01"],
  lighthouse: ["M10 2h4", "M9 6h6l1 16H8Z", "M8.5 12h7", "M18 5l3-1", "M6 5 3 4"],
  droplet: ["M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"],
  well: ["M4 9h16", "M6 9V5l6-3 6 3v4", "M5 13h14v8H5Z", "M12 9v4"],
  flame: ["M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"],
  bench: ["M3 9h18", "M3 13h18", "M5 13v6", "M19 13v6", "M5 5v4", "M19 5v4"],
  streetlight: ["M9 22h6", "M12 22V4", "M12 4h5v3", "M15 9a2 2 0 0 0 4 0Z"],
  fence: ["M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z", "M6 8h4", "M6 18h4", "m12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z", "M14 8h4", "M14 18h4", "m20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"],
  bridge: ["M2 16h20", "M2 8c3 0 7 3 10 3s7-3 10-3", "M6 9.5V16", "M12 11v5", "M18 9.5V16"],
  car: ["M5 17H3v-5l2-5h14l2 5v5h-2", "M9 17h6", "M7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "M17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "M3 12h18"],
  sailboat: ["M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z", "M21 14 10 2 3 14h18Z", "M10 2v16"],
  balloon: ["M12 2a6 6 0 0 0-6 6c0 4 6 9 6 9s6-5 6-9a6 6 0 0 0-6-6Z", "M10 19h4v3h-4Z"],
  ferris: ["M12 2a8 8 0 1 0 0 16 8 8 0 1 0 0-16Z", "M12 2v16", "M4 10h16", "m7 22 5-12 5 12"],
  palm: ["M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4", "M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3", "M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35", "M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14"],
  pine: ["M12 2 6 10h3l-4 6h14l-4-6h3Z", "M12 16v6"],
  bush: ["M4 18a4 4 0 0 1 2-7.5 5 5 0 0 1 9.5-2A4 4 0 0 1 20 18Z", "M3 21h18"],
  mushroom: ["M3 12a9 7 0 0 1 18 0Z", "M10 12v8a2 2 0 0 0 4 0v-8"],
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
const AT: Readonly<Record<"connected" | "building", readonly Part[]>> = {
  connected: [["Effect", "carries each call here", DOCS.effect], ["WebMCP", "has the same tools", DOCS.webmcp]],
  building: [["Effect UI", "redraws this live", DOCS.ui], ["Effect", "checks each write", DOCS.effect], ["Artifacts", "commits it", DOCS.artifacts]],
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
  h.span.children(`Contact: ${CONTACT}`),
));
/** The three things you do, the landing's pictures: five words or less each (owner, 2026-11-28). */
const STEPS: readonly (readonly [Icon, string, string])[] = [
  ["plug", "cyan", "Connect your agent"], ["chat", "amber", "Ask for your world"], ["globe", "pink", "Walk the galaxy"],
];

/** An icon as a CSS mask over its color (the view has no SVG elements): the paths drawn as a stroked SVG data URL. */
const maskOf = (name: Icon) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name].map((d) => `<path d="${d}"/>`).join("")}</svg>`)}")`;
const icon = Def.fragment((h, name: Icon) => h.i.class("l-i").attrs({ "aria-hidden": "true", style: `--icon:${maskOf(name)}` }));

/** Every Copy button. Pressed, it keeps its label and so its width: the icon becomes a green check and the button is
 *  greyed and off until CoolCopy brings it back. `name`: what it copies. */
const copyButton = Def.fragment((h, p: { what: string; text: string; name: string; copied: boolean; look: readonly string[]; label?: string; mark?: Icon }) =>
  h.button.attr("type", "button").class("copy-btn", ...p.look).disabled(p.copied)
    .attrs({ "data-copy": p.what, "aria-label": p.copied ? "Copied" : `Copy ${p.name}` })
    .on("click", PageMessage.ClickedCopy({ what: p.what, text: p.text })).children(icon(h, p.copied ? "check" : p.mark ?? "copy"), p.label ?? "Copy"));

/** Always there once you're in the studio, bottom right: is your agent's MCP connected? Press it for the line that
 *  connects, or the one that brings your agent back. */
const pillView = Def.fragment((h, p: { state: flows.Mcp; open: boolean; artist: string | null; held: boolean; mins: number | null; line: string; shown: string; copied: boolean }) => {
  const words = p.state === "on" ? "MCP: active" : p.state === "quiet" ? `MCP: last seen ${p.mins} min ago` : "MCP: not connected";
  const who = p.artist ?? "your agent";
  return h.div.class("mcp", p.state).children(
    p.open && h.div.class("mcp-card").attrs({ role: "group", "aria-label": "MCP connection" }).children(
      h.p(p.state === "off" ? "No agent is connected." : p.held && p.state === "on" ? `${who} is connected.` : p.state === "on" ? `Heard from ${who} just now.` : `Nothing from ${who} for ${p.mins} min.`),
      h.p.class("muted").children("This line connects again any time:"),
      h.code(p.shown),
      copyButton(h, { what: "reconnect", text: p.line, name: "the line from the pill", copied: p.copied, look: ["mini-line"] }),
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

/** The thread, newest at the bottom (the list is reversed by style.css): your lines, then its replies. An ask you only
 *  copied isn't one of your lines: it is on the clipboard, not sent, and says so. */
const threadView = Def.fragment((h, s: { log: readonly Logged[]; who: string }) => h.ol.class("feed").attrs({ "aria-label": "Your thread with your agent", "aria-live": "polite" }).children(
  ...s.log.map((l) => {
    return h.li.key(String(l.n)).class(`t-${l.kind}`, l.error !== null && "bad").children(
      l.kind !== "sub" && l.kind !== "copied" && h.b.class("by").children(l.kind === "you" ? "you >" : `${s.who} >`),
      l.kind === "copied" && h.small(`copied · paste it into ${s.who === "Claude Code" ? "Claude" : "your agent"}`),
      h.span.class("what").children(l.tool),
      ...l.wrote.slice(0, 6).map((w: Wrote) => h.span.key(w.path).class("wrote", w.how).children(`${w.how === "gone" ? "-" : w.how === "new" ? "+" : "~"} ${w.path}${w.how === "gone" ? "" : ` ${sizeWords(w.bytes)}`}`)),
      l.error !== null && l.error !== l.tool && h.span.class("why").children(l.error),
    );
  }),
  s.log.length === 0 && h.li.key("none").class("t-sub").children("Say something in its chat: what it says and does shows here."),
));
/** A secret never shows until the person asks (owner, 2026-11-29: streamers show this page): the room in any line. */
export const masked = (text: string, room: string, reveal: boolean) => (reveal ? text : text.replaceAll(room, "••••••"));

/** Your agent and AgentWorld, joined: a small card in the pill's colour. */
const linkCard = Def.fragment((h, p: { artist: string | null; state: flows.Mcp; mins: number }) => {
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
  copyButton(h, { what: "idea", text: p.text, name: "the idea", copied: p.copied, look: ["idea-copy"] }),
));

/** A line to paste, in a picture of a terminal, with its one Copy: big for the screen's next step. */
const lineView = Def.fragment((h, p: { label: string; what: string; name: string; text: string; shown: string; copied: boolean; big: boolean }) =>
  h.div.class("term-pic", "one").attrs({ role: "group", "aria-label": p.label }).children(
    h.div.class("tp-bar").attr("aria-hidden", "true").children(h.i(), h.i(), h.i()),
    h.p.class("tp-line").children(
      h.code(p.shown),
      copyButton(h, { what: p.what, text: p.text, name: p.name, copied: p.copied, look: p.big ? ["big"] : ["big", "quiet"] })),
  ));

/** "Pick your land": two big buttons for a new person, and a small way to keep the desert. */
const PICTURES: Readonly<Record<string, Icon>> = { "Hill village": "hill", "Neon city": "city" };
const landPicker = Def.fragment((h) => h.div.class("pick").attrs({ role: "group", "aria-label": "Pick your land" }).children(
  h.b("Pick your land"),
  ...LANDS.map((l) => h.button.key(l.name).class("pick-land", l.name === "Neon city" ? "neon" : "hill").attrs({ type: "button", "data-land": l.name })
    .on("click", PageMessage.ClickedLand({ name: l.name })).children(icon(h, PICTURES[l.name] ?? "city"), l.name)),
  h.button.attr("type", "button").class("pick-keep").on("click", PageMessage.ClickedLand({ name: "" })).children("Keep the desert"),
));

/** Each kit part's picture, and its word for one and for more (parts.ts counts them). */
const PART_LOOK: Readonly<Record<KitPart, readonly [Icon, string, string]>> = {
  building: ["house", "building", "buildings"], trees: ["tree", "tree", "trees"], cactus: ["sprout", "cactus", "cacti"], rocks: ["mountain", "rock", "rocks"],
  grass: ["leaf", "tuft", "tufts"], flowers: ["flower", "flower", "flowers"], flyers: ["plane", "flyer", "flyers"], lamp: ["bulb", "lamp", "lamps"],
  water: ["waves", "pool", "pools"], path: ["route", "path", "paths"], streets: ["grid", "crossroads", "crossroads"], sign: ["signpost", "sign", "signs"],
  creature: ["bird", "creature", "creatures"], box: ["box", "box", "boxes"], voxels: ["box", "voxel shape", "voxel shapes"], sprite: ["sparkles", "sprite", "sprites"],
  model: ["bot", "model", "models"], smoke: ["cloud", "smoke", "smokes"],
  tower: ["castle", "tower", "towers"], barn: ["warehouse", "barn", "barns"], tent: ["tent", "tent", "tents"], windmill: ["fan", "windmill", "windmills"],
  lighthouse: ["lighthouse", "lighthouse", "lighthouses"], fountain: ["droplet", "fountain", "fountains"], well: ["well", "well", "wells"],
  campfire: ["flame", "campfire", "campfires"], bench: ["bench", "bench", "benches"], streetlight: ["streetlight", "street light", "street lights"],
  fence: ["fence", "fence", "fences"], bridge: ["bridge", "bridge", "bridges"], car: ["car", "car", "cars"], boat: ["sailboat", "boat", "boats"],
  balloon: ["balloon", "balloon", "balloons"], ferris: ["ferris", "Ferris wheel", "Ferris wheels"], palms: ["palm", "palm", "palms"],
  pines: ["pine", "pine", "pines"], bushes: ["bush", "bush", "bushes"], mushrooms: ["mushroom", "mushroom", "mushrooms"],
};
const partsView = Def.fragment((h, parts: readonly { part: KitPart; count: number }[]) => h.ul.class("parts").attr("aria-label", "The kit parts in your world").children(
  ...parts.map(({ part, count }) => {
    const [i, one, many] = PART_LOOK[part], word = count === 1 ? one : many;
    return h.li.key(part).attrs({ title: `${count} ${word}` }).children(icon(h, i), h.b(count.toLocaleString("en")), h.small(word));
  })));
/** What Edit it copies, for the person to finish in their agent's chat. */
const EDIT_ASK = "Change my world: ";

/** Export GIF: its own button, which shows how far along it is. */
const exportButton = Def.fragment((h, gif: GifState) => h.button.attr("type", "button").class("tile", "export").disabled(gif.busy)
  .attrs({ "aria-label": gif.busy ? gif.says : "Export GIF", title: "Export GIF: three seconds of your world" })
  .on("click", PageMessage.ClickedExportGif()).children(icon(h, "download"), gif.busy ? gif.says.match(/\d+%/)?.[0] ?? "…" : "Save a GIF"));

// The landing: one screen over the night city (city.ts), no scrolling. The sign, the pitch, the three things you do
// as pictures, one bright button (Create your world), the ready-made worlds, and a small row: Skip to the page, How
// it's built (opens under it), Cmd+K. Connecting your AI waits in the console, where it is the next step.
const landingView = Def.fragment((h, explain: boolean, who: string | null, mine: boolean) => h.div.class("l-wrap").children(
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
        // Signed in and back at the root: the page is already on your world, so this only puts the landing away.
        mine && h.button.attr("type", "button").class("l-create", "l-mine").on("click", PageMessage.ClickedLeaveLanding())
          .children(icon(h, "globe"), "My world"),
        h.span.class("l-who").children(who ? `Signed in as ${who}` : "Free, with an eqosys sign-in"),
      ),
      h.div.class("l-try").children(h.span.class("l-alt").children("Or try one:"), tryView(h)),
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
      flow: flows.begin($.props.made), pill: false, big: false,
      checked: null, checkAt: 0,
      marking: false, explain: false, picked: false, caption: null, other: false, reveal: false,
      folder: { clone: null, says: null, busy: false, rekeyed: false, lands: false, chat: false },
      sending: null, idea: 0, ideaAt: 0 };
    return $.props.back ? $.set(model).run(FocusNext.make({ step: lockLine($.props.who !== null, model.made) === null ? "galaxy" : "first" })) : model;
  },
  update: ($, message) => {
    switch (message._tag) {
      case "ChangedRelay": return $.evolve({ online: message.online, flow: message.online ? $.model.flow : flows.next($.model.flow, { type: "offline" }) });
      case "Left": return $.evolve({ flow: flows.next($.model.flow, { type: "left", now: message.now }) });
      case "Heard": {
        const flow = flows.next($.model.flow, { type: "heard", now: message.now, ago: message.ago, live: message.live, agent: message.agent });
        // A call tells of itself too (ReceivedAgentCall); only a hello from an agent that is here takes the landing down,
        // except a signed-in person's: My world is theirs to press.
        return $.evolve({ flow, landing: $.model.landing && ($.props.mine || !(message.agent !== null && flows.mcp(flow) === "on")) });
      }
      case "Ticked": {
        // A new idea every IDEA_MS once connected, so the first one is there to meet you; a "Copied" goes with the old one.
        const flow = flows.next($.model.flow, { type: "tick", now: message.now });
        // Stuck after Claude Code's line: ask the room which step it heard, now and every CHECK_MS.
        if (flow.state === "help" && flow.via === "line" && message.now - $.model.checkAt >= CHECK_MS) {
          return $.evolve({ flow, ideaAt: message.now, checkAt: message.now })
            .run(CheckConnect.make({ room: $.props.room, within: message.now - (flow.since ?? message.now) }));
        }
        if (!flows.connected(flow)) return $.evolve({ flow, ideaAt: message.now });
        if (message.now - $.model.ideaAt < IDEA_MS) return $.evolve({ flow });
        return $.evolve({ flow, ideaAt: message.now, idea: ($.model.idea + 1) % ideasFor($.model.page).length, copied: $.model.copied === "idea" ? null : $.model.copied });
      }
      case "ClickedShuffle": return $.evolve({ idea: ($.model.idea + SHUFFLE_BY) % ideasFor($.model.page).length, ideaAt: $.model.flow.now, copied: $.model.copied === "idea" ? null : $.model.copied });
      case "ClickedPill": return $.evolve({ pill: !$.model.pill });
      case "ClickedBig": return $.evolve({ big: !$.model.big });
      case "Said": return $.evolve({ log: logged($.model.log, { kind: "sub", tool: message.text, error: message.bad ? message.text : null, wrote: [] }) });
      case "ArrivedBuilt": {
        const { model } = step($.model, { _tag: "Arrive", page: message.page });
        // Reported even when it changes nothing: the agent's calls behind it wait for this (agent.ts).
        if (model === $.model) return $.set($.model).run(ReportPage.make({ call: message.call, error: null, page: $.model.page }));
        return $.set({ ...model, landing: false, flow: flows.next(model.flow, { type: "wrote" }),
          log: logged(model.log, { kind: "call", tool: "built while this page was closed", error: null, wrote: wrote($.model.page, model.page) }) })
          .run(ReportPage.make({ call: message.call, error: null, page: model.page }));
      }
      case "Checked": return $.evolve({ checked: message.verdict });
      case "ClickedOther": {
        const other = !$.model.other, f = $.model.folder;
        // Opened signed in, the folder is asked for once: the server makes it the first time.
        return other && $.props.who !== null && f.clone === null && !f.busy
          ? $.evolve({ other, folder: { ...f, busy: true, says: null } }).run(FetchFolder.make({ rekey: false }))
          : $.evolve({ other });
      }
      case "ClickedFold": return $.evolve({ folder: { ...$.model.folder, [message.which]: !$.model.folder[message.which] } });
      case "ClickedNewKey": return $.model.folder.busy ? $.model : $.evolve({ folder: { ...$.model.folder, busy: true, says: null } }).run(FetchFolder.make({ rekey: true }));
      case "GotFolder": return $.evolve({ folder: { ...$.model.folder, busy: false, clone: message.clone ?? $.model.folder.clone, says: message.error, rekeyed: message.rekeyed || ($.model.folder.rekeyed && message.clone === null) } });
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
        return $.set({ ...$.model, sending, copied: message.what }).run(CopyText.make({ what: message.what, text: message.text }));
      }
      case "CompletedCopy": {
        const { sending, log } = $.model;
        // Copying an idea puts it in the thread, as what you are sending.
        const said = sending !== null && (log[0]?.kind !== "copied" || log[0].tool !== sending);
        return $.set({ ...$.model, copied: message.what, sending: null, flow: copiedFlow($.model.flow, message.what), log: said ? logged(log, { kind: "copied", tool: sending, error: null, wrote: [] }) : log })
          .run(CoolCopy.make({ what: message.what }));
      }
      case "CooledCopy": return $.model.copied === message.what ? $.evolve({ copied: null }) : $.model;
      case "FailedCopy": return $.evolve({ copied: `failed: ${message.what}`, sending: null, flow: copiedFlow($.model.flow, message.what) });
      // The console would cover them: put away, as Hide does, and Show brings it back.
      case "TalkBegan": return $.evolve({ full: true });
      case "ClickedFull": return $.evolve({ full: !$.model.full });
      case "ClickedLeaveLanding": return $.evolve({ landing: false });
      // On your own world's landing, a ready-made world opens in a room of its own, never over yours.
      case "ClickedTry": if ($.props.mine && $.model.landing) return $.run(TryElsewhere.make({ name: message.name })); break;
      case "ClickedExplain": return $.evolve({ explain: !$.model.explain });
      case "ClickedCreate": return $.run(CreateWorld.make({ room: $.props.room }));
      case "ClickedLand": {
        if (message.name === "") return $.props.back && choosing($.props.who, $.model) ? $.evolve({ picked: true }).run(FocusNext.make({ step: "ask" })) : $.evolve({ picked: true });
        break;
      }
      // No eqosys to sign in with (local dev, or it is down): open the studio in this browser rather than look dead.
      case "CreatedWorld": return message.went === "away" ? $.model : $.evolve({ landing: false });
      case "Saw": {
        if (message.what === "read") return $.evolve({ landing: false, flow: flows.next($.model.flow, { type: "call" }) });
        const flow = flows.next($.model.flow, { type: "frame", what: message.what });
        // The agent's world loaded clean: save it as made. Once at a time, and only for the AI's work: after Start over
        // or Undo what loads may be the page's own.
        return message.what === "loaded" && flow.clean && flow.world === "made" && !$.model.made && !$.model.marking && !handedOut($.model.page)
          ? $.set({ ...$.model, flow, marking: true }).run(MarkMade.make({ room: $.props.room, page: $.model.page, signedIn: $.props.who !== null }))
          : $.evolve({ flow });
      }
      case "ClickedShare": return $.run(ShareView.make({ room: $.props.room }));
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
    // A write or edit that lands is building; a status says the agent is here. A person's Cmd+K tool says neither.
    const wroteNow = call > 0 && WRITES.includes(r._tag) && error === null;
    const flow = wroteNow ? flows.next(model.flow, { type: "wrote" }) : call > 0 && r._tag === "Status" ? flows.next(model.flow, { type: "call" }) : model.flow;
    // A status is the agent talking; its other calls are what it does; a person's click is your own line.
    const kind = call === 0 ? "you" : r._tag === "Status" ? "say" : "call";
    const files = wrote($.model.page, model.page);
    // The caption: the agent's own words, or the file it just wrote. A person's click and a refused call leave it.
    const says = call === 0 || error !== null ? null : r._tag === "Status" ? r.text : doing(files);
    const caption = says === null ? $.model.caption : { text: says, at: flow.now };
    return $.set({ ...model, landing, flow, caption, log: logged(model.log, { kind, tool, error, wrote: files }) })
      .run(ReportPage.make({ call, error, page: model.page }));
  },
  subscriptions: () => [
    Subscription.make("agent", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).calls; })).pipe(
      Stream.map((m) => (m._tag === "Call" ? PageMessage.ReceivedAgentCall({ call: m.call }) : PageMessage.ArrivedBuilt({ call: m.call, page: m.page }))))),
    Subscription.make("relay", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).online; })).pipe(
      Stream.changes, Stream.map((online) => PageMessage.ChangedRelay({ online })))),
    Subscription.make("heard", Stream.unwrap(Effect.gen(function* () { return (yield* Agent).heard; })).pipe(
      Stream.map((h) => (h === "left" ? PageMessage.Left({ now: Date.now() }) : PageMessage.Heard({ ...h, now: Date.now() }))))),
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
    Subscription.make("console", Stream.fromQueue(consoleAsks).pipe(Stream.map((a) => (a === "undo" ? PageMessage.ClickedUndo() : a === "reset" ? PageMessage.ClickedReset() : PageMessage.TalkBegan())))),
    Subscription.make("galaxy", Stream.fromQueue(galaxyAsks).pipe(Stream.map((on) => (on ? PageMessage.ClickedGalaxy() : PageMessage.ClickedBack())))),
  ],
  view: (h, { page, past, log, online, draft, waiting, copied, gif, full, landing, galaxy, explain, flow, made, picked, other, folder, reveal, pill, big, idea, checked, caption }) => {
    const { room, origin, who } = h.props;
    const locked = lockLine(who !== null, made);
    // The map is drawn by galaxyView.ts in its own layer over the page, up for as long as this element is (its mount);
    // here only the way back.
    if (galaxy) return h.div.class("galaxy-mode").key("galaxy").attr("data-galaxy", "on").onMount(ShowGalaxy({ room })).children(
      h.button.attr("type", "button").class("galaxy-back").on("click", PageMessage.ClickedBack()).children(icon(h, "back"), "Back to my world"));
    if (landing) return landingView(h, explain, who, h.props.mine);
    const asks = ideasFor(page), links = linksFor(origin, room);
    const line = claudeStart(links, made || flow.world === "made"), promptText = prompt(links);
    const { state, agent: artist } = flow, inside = flows.connected(flow), past_gate = inside || state === "lost";
    // Which agent this is, for the words that bring it back: Claude Code's terminal, or any other's chat.
    const claude = flow.via === "line" || (flow.via === null && (artist === null || artist === "Claude Code"));
    // The agent folder's two lines, once the server has given its link.
    const viaFolder = flow.via === "folder" && folder.clone !== null;
    const folderText = folder.clone === null ? "" : cloneLines(folder.clone);
    // Only this screen's own copy buttons (and the pill's) leave a line to select by hand.
    const here = inside ? [{ what: "idea", text: asks[idea % asks.length]! }, { what: "edit", text: EDIT_ASK }] : [{ what: "line", text: line }, { what: "folder", text: folderText }, { what: "repoint", text: folder.clone === null ? "" : repointLines(folder.clone) }, { what: "prompt", text: promptText }, { what: "install", text: CLAUDE_INSTALL }];
    // What the pill offers: the same line as screen one, or the prompt once an agent that isn't Claude Code has left.
    const back = state === "lost" && !claude ? (viaFolder ? folderText : promptText) : line;
    const failed = [...here, { what: "reconnect", text: back }].find((c) => copied === `failed: ${c.what}`)?.text;
    const doc = worldDoc(page);
    // A signed-in person whose world is still the untouched starter, once their agent is in: one tap says what it starts as.
    const choose = inside && choosing(who, { page, picked, made });
    // Only when the clipboard says no is there a line to read: the one to select by hand (the person asked to copy it).
    const byHand = failed !== undefined && h.p.class("by-hand").attr("role", "alert").children("Select and copy:", h.code(failed));
    const title = h.h2.children(h.span.class("t-dot", "live", online && "on").attrs({ role: "img", "aria-label": online ? "AgentWorld is open" : "Opening AgentWorld" }), "agentworld",
      h.span.class("t-path").children(` ~/r/${masked(room, room, reveal)}`));
    const eye = h.button.attr("type", "button").class("eye").attrs({ "aria-pressed": reveal ? "true" : "false", "aria-label": reveal ? "Hide the secret link" : "Show the secret link", title: "Your room's link is its key: hidden while you stream" })
      .on("click", PageMessage.ClickedReveal()).children(icon(h, reveal ? "eyeOff" : "eye"));
    const hide = h.button.attr("type", "button").class("hide").attr("title", "Put the console away to see your world").on("click", PageMessage.ClickedFull()).children("Hide");
    const galaxyTile = (extra?: string, label = "Roam") => h.button.attr("type", "button").class("tile", extra, locked ? "locked" : "next").attrs({ "data-galaxy-tile": "", "aria-label": locked ? `Agent Galaxy: ${locked}` : "Agent Galaxy", title: locked ?? "Roam: your land next to everyone's" }).attr("aria-disabled", locked ? "true" : undefined)
      .on("click", PageMessage.ClickedGalaxy()).children(icon(h, locked ? "lock" : "globe"), label);
    const lockView = h.p.class("lock-line").attr("data-galaxy-lock", locked ?? "").children(icon(h, "lock"), locked ?? "");
    const lastError = log.find((l) => l.kind === "call" || l.kind === "say" || l.error !== null)?.error ?? null;
    const mcp = flows.mcp(flow);
    const mins = flow.at === null ? 0 : Math.round((flow.now - flow.at) / 60_000);
    const built = state === "made" ? countParts(page.files["world.js"] ?? "") : [];
    const files = (state === "building" || state === "made") && filesView(h, { files: listing(page), log, busy: state === "building" && mcp === "on" });
    // A line to copy, masked like every place the room could show.
    const pasteLine = (what: string, text: string, name: string, label: string, isBig = true) =>
      lineView(h, { label, what, name, text, shown: masked(text.split("\n")[0]! + (text.includes("\n") ? " …" : ""), room, reveal), copied: copied === what, big: isBig });
    // The folder's lines: the key and the repo as dots, always (folderWords.ts).
    const folderLine = (what: string, text: string, label: string, isBig = true) =>
      lineView(h, { label, what, name: label.toLowerCase(), text, shown: text.split("\n").map((l) => l.replace(/https?:\/\/\S+/, (u) => shownClone(u))).join("  ·  "), copied: copied === what, big: isBig });
    // "Using another agent?": the agent folder (plan section 5). What lands on your computer is said above Copy.
    const folderView = h.div.class("folder").key("folder").attrs({ role: "group", "aria-label": "Your agent folder" }).children(
      h.h4.children(icon(h, "box"), "Take your agent folder"),
      who === null ? h.button.attr("type", "button").class("big").on("click", PageMessage.ClickedCreate()).children("Sign in to get your folder")
        : h.div.class("folder-body").children(
          h.p.class("lands").children(WE_INSTALL_NOTHING),
          h.button.attr("type", "button").class("other-link").attr("aria-expanded", folder.lands ? "true" : "false").on("click", PageMessage.ClickedFold({ which: "lands" })).children("What lands on my computer?"),
          folder.lands && h.ul.class("help", "lands-list").children(...WHAT_LANDS.map((t, i) => h.li.key(`l${i}`).children(t))),
          h.ol.class("folder-steps").children(
            h.li.key("paste").children("Paste these two lines in your terminal",
              folder.clone !== null ? folderLine("folder", folderText, "The lines for your terminal")
                : h.p.class("running").attr("role", "status").children(folder.busy ? "Making your folder…" : "")),
            h.li.key("open").children("Open this folder with your agent. Say yes if it asks you to trust it."),
            h.li.key("say").children("Say: build my world.")),
          folder.says !== null && h.p.class("oops").attr("role", "alert").children(icon(h, "info"), folder.says),
          folder.rekeyed && folder.clone !== null && h.p.class("running").children("New key made: the old one no longer works. Cloned before? Paste these inside my-world:"),
          folder.rekeyed && folder.clone !== null && folderLine("repoint", repointLines(folder.clone), "The lines for a folder you cloned before", false),
          h.p.class("small").children(
            "This folder holds your key. Keep it to yourself. ",
            h.button.attr("type", "button").class("other-link").attr("aria-busy", folder.busy ? "true" : "false").disabled(folder.busy || folder.clone === null).on("click", PageMessage.ClickedNewKey()).children(icon(h, "key"), "New key"),
            " ", h.a.attrs(out(GET_GIT)).children("No git? Get it"),
            " ", h.button.attr("type", "button").class("other-link").attr("aria-expanded", folder.chat ? "true" : "false").on("click", PageMessage.ClickedFold({ which: "chat" })).children("Chat-only agent")),
          folder.chat && h.p.class("running").children("Paste this into your agent's chat. Any agent that can run curl."),
          folder.chat && pasteLine("prompt", promptText, "the prompt", "The prompt for any agent", false),
        ),
    );
    const gotNote = log.find((l) => l.kind === "sub" && l.tool.startsWith(GOT_NOTE))?.tool;
    // The thread with your agent: what you send as your lines, what it says and does as its replies, and the input line.
    const thread = inside && h.div.class("thread").key("thread").children(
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
      // Once made, Share takes the Galaxy tile's place here (Cmd+K has it at every stage).
      state !== "made" ? galaxyTile() : h.button.attr("type", "button").class("tile").attrs({ "aria-label": "Share", title: "Copy a view link: people can look, not change it" })
        .on("click", PageMessage.ClickedShare()).children(icon(h, "share"), "Share"),
    );
    return h.div.class("shell", full && "full").children(
      // Someone's codeSplitter page behind everything: its own sandbox (opaque origin, scripts only), no referrer.
      page.backdrop && h.iframe.class("backdrop").key(`bd-${page.backdrop}`).attrs({
        src: backdropUrl(page.backdrop), sandbox: "allow-scripts", referrerpolicy: "no-referrer", title: `@${page.backdrop}'s codeSplitter page`, "aria-hidden": "true", tabindex: "-1",
      }),
      h.main.class("page", page.backdrop && "over").children(
        // The world the agent wrote, sealed: scripts run in an opaque origin, with no reach into this page.
        WorldFrame(h).room(room).doc(doc),
        // What the agent is doing right now, over the world, for as long as it keeps working (and with the console put
        // away too: someone watching the world sees it). Keyed by the words, so each new one fades in.
        inside && caption !== null && flow.now - caption.at < CAPTION_MS && h.p.class("caption").key("caption").attrs({ role: "status", "aria-live": "polite" }).children(
          h.span.class("cap-dot").attr("aria-hidden", "true"),
          h.span.class("cap-who").children(artist ?? "Your agent"),
          h.span.class("cap-text").key(`cap-${caption.at}-${caption.text}`).children(caption.text)),
        // Put away (Hide, or ?full on the link), the console leaves one small button to bring it back.
        full && h.button.attr("type", "button").class("full-toggle").attr("title", "Show the console").on("click", PageMessage.ClickedFull()).children("Show"),
      ),
      choose && landPicker(h),
      // The console, over the world until Hide puts it away: one screen per state (flow.ts), and nothing else until an
      // agent has connected (owner, 2026-11-30). Then it is a terminal window you drag by its title bar (drag.ts). The
      // room's link never shows unless the eye is pressed.
      !full && h.aside.class("dock", past_gate && "slim", big && past_gate && "terminal").attrs({ "aria-label": "Console", "data-state": state }).children(
        !past_gate ? h.div.class("dock-head").key("head").children(title, h.div.class("head-btns").children(eye, hide))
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
          state === "need-agent" && h.section.class("stage").key(state).attr("aria-label", "Connect your agent").children(
            h.h3.class("stage-title").children("Open Terminal, paste this, press Enter"),
            pasteLine("line", line, "the line", "The line for Terminal"),
            h.p.class("running", "lands").children(CLAUDE_LINE_LANDS),
            h.button.attr("type", "button").class("other-link").attr("aria-expanded", other ? "true" : "false").on("click", PageMessage.ClickedOther()).children("Using another agent?"),
            other && folderView,
            byHand,
          ),
          state === "waiting" && h.section.class("stage").key(state).attr("aria-label", "Waiting for your agent").children(
            h.h3.class("stage-title").children(claude ? "Claude asks if you trust this folder: say yes." : viaFolder ? "Open the folder with your agent and say: build my world." : "Paste it into your agent's chat. Let it run curl."),
            claude && h.p.class("running").children("Claude already open? Type /exit, then paste the line again."),
            claude ? pasteLine("line", line, "the line", "The line for Terminal", false) : viaFolder ? folderLine("folder", folderText, "The lines for your terminal", false) : pasteLine("prompt", promptText, "the prompt", "The prompt for any agent", false),
            byHand,
          ),
          state === "help" && h.section.class("stage").key(state).attr("aria-label", "Not connected yet").children(
            h.h3.class("stage-title").children("Not connected yet?"),
            // The connect check's answer, once it has one: the step that failed and what to do (connect.ts).
            claude && checked === "room" ? h.ol.class("help").children(
              h.li.key("room").children("This page can't reach Agent World. Check your internet, then reload."))
            : claude && checked === "line" ? h.ol.class("help").children(
              h.li.key("line").children("Your agent hasn't come yet. Paste the line in Terminal, not inside Claude."),
              h.li.key("trust").children("Claude asked if you trust this folder? Say yes."),
              h.li.key("open").children("Claude already open? Type /exit, then paste the line again."),
              h.li.key("found").children("\"command not found\"? This downloads and runs Anthropic's Claude Code installer:", pasteLine("install", CLAUDE_INSTALL, "the install line", "Install Claude Code", false)))
            : claude && checked === "ok" ? h.ol.class("help").children(
              h.li.key("ok").children(icon(h, "check"), "Agent World hears your agent. Reload this page."))
            : claude
              ? h.ol.class("help").children(
                h.li.key("found").children("\"command not found\"? This downloads and runs Anthropic's Claude Code installer:", pasteLine("install", CLAUDE_INSTALL, "the install line", "Install Claude Code", false)),
                h.li.key("mcp").children("In Claude, type /mcp: agentworld should say connected."),
                h.li.key("where").children("Paste the line in Terminal, not inside Claude."))
              : viaFolder ? h.ol.class("help").children(
                h.li.key("clone").children("Did git clone finish?"),
                h.li.key("inside").children("Are you inside my-world? Open that folder with your agent."),
                h.li.key("trust").children("Did you say yes to trust it?"),
                h.li.key("restart").children("Restart the agent."))
              : h.ol.class("help").children(
                h.li.key("chat").children("Paste the prompt into your agent's chat."),
                h.li.key("curl").children("Let it run curl when it asks.")),
            claude ? pasteLine("line", line, "the line", "The line for Terminal", false) : viaFolder ? folderLine("folder", folderText, "The lines for your terminal", false) : pasteLine("prompt", promptText, "the prompt", "The prompt for any agent", false),
            byHand,
          ),
          state === "connected" && h.section.class("stage", "on").key(state).attr("aria-label", "Connected").children(
            linkCard(h, { artist, state: mcp, mins }),
            h.h3.class("stage-title").children(icon(h, "check"), "Connected"),
            h.p.class("tell").children(`Now tell ${artist === null || artist === "Claude Code" ? "Claude" : artist === "Your agent" ? "your agent" : artist} what you want`),
            ideaView(h, { title: "Try one of these", text: asks[idea % asks.length]!, copied: copied === "idea" }),
            byHand,
            thread,
          ),
          state === "building" && h.section.class("stage", "busy").key(state).attr("aria-label", "Building").children(
            linkCard(h, { artist, state: mcp, mins }),
            !flow.clean && h.p.class("oops").attr("role", "alert").children(icon(h, "info"), lastError ?? "Your agent is fixing an error"),
            byHand,
            // Over the thread, which grows by the line a Copy adds: under it, the button would jump.
            ideaView(h, { title: "Ideas", text: asks[idea % asks.length]!, copied: copied === "idea" }),
            thread,
            files,
          ),
          state === "made" && h.section.class("stage", "won").key(state).attr("aria-label", "Your world is made").children(
            linkCard(h, { artist, state: mcp, mins }),
            h.p.class("badge").children(icon(h, "sparkles"), "World builder"),
            h.h4.class("built-head").children("How your land is built"),
            built.length > 0 && partsView(h, built),
            files,
            h.p.class("kept").children(icon(h, "box"), h.a.attrs(out(DOCS.artifacts)).children("Every version kept in Cloudflare Artifacts")),
            // Its two buttons, and nothing else: Edit it keeps its label pressed, so nothing moves.
            h.div.class("tiles", "made-acts").children(
              copyButton(h, { what: "edit", text: EDIT_ASK, name: "a change for your agent", copied: copied === "edit", look: ["tile", "big-tile"], label: "Edit it", mark: "pencil" }),
              galaxyTile("big-tile", "Explore the galaxy")),
            locked && lockView,
            byHand,
          ),
          state === "lost" && h.section.class("stage").key(state).attr("aria-label", "Your agent left").children(
            h.h3.class("stage-title").children("Your agent left"),
            h.p.class("tell").children(claude ? "Open Terminal, paste this, press Enter" : "Paste this into its chat again:"),
            // The whole line, not just `cd && claude`: the agent may have connected from another folder.
            claude ? pasteLine("line", line, "the line", "The line for Terminal") : pasteLine("prompt", promptText, "the prompt", "The prompt for any agent"),
            byHand,
            // A made world is still yours to roam with the agent gone.
            flow.world === "made" && galaxyTile("big-tile"),
            flow.world === "made" && locked && lockView,
          ),
          inside && state !== "made" && acts,
          inside && state !== "made" && locked && lockView,
          (state === "connected" || state === "building") && creditsView(h, AT[state]),
          !gif.busy && gif.says !== "" && h.p.class("muted").attr("role", "status").children(gif.says),
        ),
      ),
      pillView(h, { state: mcp, open: pill, artist, held: flow.held, mins: flow.at === null ? null : mins, line: back, shown: masked(back === line ? line : viaFolder && back === folderText ? "The lines for your agent folder (Copy)" : "The prompt for any agent (Copy)", room, reveal), copied: copied === "reconnect" }),
    );
  },
});

export const ProfilePage = ProfilePageNoDeps.pipe(Component.provide(ReportPage.layer));
