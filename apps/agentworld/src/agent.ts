// The door between agents and the page, in the page. Its Layer, for as long as the page is mounted:
// - puts the page's tools up (`@rustybuns/util/commands`): WebMCP when the browser has document.modelContext, and
//   window.__commands always;
// - keeps a socket to the page's room on the relay (relay.ts), so an agent in a terminal reaches the same tools:
//   each call that comes down the socket runs through the same registry, and its answer goes back up.
// A call is checked against its Schema, goes into the page as a message (`calls`) and waits for the page to say
// what came of it (`report`): the page after it, or why it couldn't. The room's own tools (its models, how to
// connect) are answered by the server, and are put up here too, so every door has every tool.
import { addCommands, type Command, runCommand } from "@rustybuns/util/commands";
import { check, field } from "@rustybuns/util/guard";
import { connectSocket } from "@rustybuns/util/socket";
import { Context, Effect, Layer, Option, Queue, Schema, Stream } from "effect";
import { changed, checked, fileRead, looked, noteBox, refused } from "./answers.ts";
import { Page } from "./page.ts";
import { FROM_PAGE } from "./relay.ts";
import { Built, BUILD_TOOLS, Bye, decode, decodeReadFile, type FromPage, Hello, inputSchema, READ, READ_FILE, Request, ROOM_TOOLS, ToPage, type Tool, TOOLS } from "./tools.ts";
import { SAID_KEY, worldDoc } from "./world.ts";

export { Request };
export const Call = Schema.Struct({ call: Schema.Number, tool: Schema.String, request: Request });
export type Call = typeof Call.Type;

export interface Report { readonly call: number; readonly error: string | null; readonly page: Page }
/** An agent's page_read, and what the world's frame said (world.ts), for the console's stage. */
export const Seen = Schema.Literals(["read", "start", "loaded", "error"]);
export type Seen = typeof Seen.Type;

/** What the socket brings, in the order it came: an agent's call, or a world built while no page was open, as the
 *  server has it. One stream, so a call sent after that world is never made before it arrives (#7137). */
export type Inbound = { readonly _tag: "Call"; readonly call: Call } | { readonly _tag: "Built"; readonly call: number; readonly page: Page };

export class Agent extends Context.Service<Agent, {
  /** The agent's calls and the worlds built without the page, in the order they came. */
  readonly calls: Stream.Stream<Inbound>;
  /** What the page saw besides calls: an agent read it (page_read), and its frame started, loaded or went wrong. */
  readonly seen: Stream.Stream<Seen>;
  /** Whether the room's relay is connected: agents in a terminal can reach the page while it is. */
  readonly online: Stream.Stream<boolean>;
  /** An agent was heard from: over MCP (relay.ts's hello, by the name the page shows, maybe before this page opened)
   *  or with a call. `ago`: how long back, in milliseconds. `live`: it holds its stream open (null: a call, which
   *  doesn't say). "left": its last stream closed. */
  readonly heard: Stream.Stream<Heard>;
  /** Lines for the construction site: what an agent read, and what the frame said of a build. */
  readonly lines: Stream.Stream<{ text: string; bad: boolean }>;
  /** The person's note for the agent (page_send_note): what is waiting, and what a reply just took. */
  readonly notes: Stream.Stream<Note>;
  /** What came of a call (0 for a person's click): answers the agent waiting on it. */
  readonly report: (r: Report) => Effect.Effect<void>;
}>()("agentworld/Agent") {}

export interface Note { readonly waiting: string; readonly sent: string }

/** Where the page is kept between visits, per room: this browser only. */
export const savedKey = (room: string) => `agentworld:${room}`;
/** Set while this browser's copy has a change the server hasn't taken yet. */
export const unsavedKey = (room: string) => `agentworld:${room}:unsaved`;

/** Whoever else needs the world as it stands (Agent Galaxy, which shows it and saves it to the server): told after
 *  each change that lands. */
const watchers = new Set<(p: Page) => void>();
let current: Page | null = null;
export const watchPage = (fn: (p: Page) => void) => { watchers.add(fn); return () => { watchers.delete(fn); }; };
/** The world as it stands, once the page is mounted. */
export const currentPage = () => current;

/** The relay's socket for this room, on the server the page came from. */
const socketUrl = (room: string) => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/r/${room}/socket`;

/** How long world_build waits for the frame to load, and then for its first frames' errors. */
const LOAD_MS = 5000, SETTLE_MS = 400;
const SLOW = "not loaded after 5 s: send it again to check";
/** An Undo, a Start over or a later change got to the frame first: what it said is about another world. */
const MOVED = "the world changed before this loaded (Undo, Start over or a later change): page_read it";

/** A command's answer as a reply frame: a write that the page refused (`{ ok: false, error }`) is a refusal. */
const replyOf = (id: number, r: unknown): FromPage =>
  refused(r) ? { t: "reply", id, ok: false, result: r, error: String(field(r, "error") ?? "refused") } : { t: "reply", id, ok: true, result: r };

/** The tools a person reaches in the Cmd+K palette too, with the one line it asks for first (when it takes one). */
const PALETTE: Readonly<Record<string, { ask?: string }>> = {
  page_set_backdrop: { ask: "A codeSplitter handle (empty takes it away)" },
  page_undo: {},
  page_reset: {},
};

export type Heard = { agent: string | null; ago: number; live: boolean | null } | "left";

export const layer = (room: string, initial: Page) => Layer.effect(Agent, Effect.gen(function* () {
  const queue = yield* Queue.unbounded<Inbound>();
  const online = yield* Queue.unbounded<boolean>();
  const heardFrom = yield* Queue.unbounded<Heard>();
  const lines = yield* Queue.unbounded<{ text: string; bad: boolean }>();
  const line = (text: string, bad = false) => Queue.offerUnsafe(lines, { text: text.slice(0, 300), bad });
  const seen = yield* Queue.unbounded<Seen>();
  const notes = yield* Queue.unbounded<Note>();
  const box = noteBox((n) => Queue.offerUnsafe(notes, n));
  /** An agent's tool: its answer takes the person's note along. A person running it from Cmd+K doesn't. */
  const carrying = (c: Command): Command => ({ ...c, execute: async (args, via) => {
    const r = await c.execute(args, via);
    return via === "agent" ? box.carry(r) : r;
  } });
  const waiting = new Map<number, (r: Report) => void>();
  let page = initial, next = 1;
  /** The last built world sent to this page, done once the page has taken it (report): calls wait for it. */
  let ahead: Promise<unknown> = Promise.resolve();
  current = initial;
  // What the world's frame said since it last loaded (world.ts's reporter): its errors and blocked loads, newest last.
  let said: string[] = [];
  let up = false;
  const frameWatch = new Set<(kind: unknown) => void>();
  /** The frame's next load: true once it has loaded (having started again first, unless it already has), false when it
   *  takes too long. */
  const nextLoad = (started = false) => {
    let end: (loaded: boolean) => void = () => {};
    const done = new Promise<boolean>((resolve) => {
      const watch = (kind: unknown) => {
        if (kind === "start") started = true;
        else if (kind === "loaded" && started) setTimeout(() => end(true), SETTLE_MS);
      };
      const late = setTimeout(() => end(false), LOAD_MS);
      end = (loaded) => { clearTimeout(late); frameWatch.delete(watch); resolve(loaded); };
      frameWatch.add(watch);
    });
    return { done, cancel: () => end(false) };
  };
  const heard = (e: MessageEvent) => {
    const frame = document.querySelector("iframe.world");
    if (!(frame instanceof HTMLIFrameElement) || e.source !== frame.contentWindow || field(e.data, SAID_KEY) !== true) return;
    const kind = field(e.data, "kind"), text = String(field(e.data, "text") ?? "");
    if (kind === "start" || kind === "loaded") Queue.offerUnsafe(seen, kind);
    else if (kind === "error" || kind === "blocked") Queue.offerUnsafe(seen, "error");
    if (kind === "start") { said = []; up = false; }
    if (kind === "loaded") up = true;
    for (const w of frameWatch) w(kind);
    // The camera's pictures and frames (pictures.ts) are nothing the agent hears about.
    if ((kind === "error" || kind === "blocked") && said.length < 20) said.push(`${kind === "blocked" ? "blocked" : "error"}: ${text}`);
  };
  addEventListener("message", heard);
  // A write's answer is the world's files (path and size), not their text: the agent asks for a file when it needs it.
  const call = (tool: Tool, args: unknown) => {
    const request = decode(tool, args);
    const id = next++;
    return new Promise<Report>((done) => {
      waiting.set(id, done);
      Queue.offerUnsafe(queue, { _tag: "Call", call: { call: id, tool: tool.name, request } });
    });
  };
  // world_build and world_edit: the same change, then what the frame said once it has loaded it, in one answer.
  const built = async (tool: Tool, args: unknown) => {
    const before = worldDoc(page);
    const load = nextLoad();
    const r = await call(tool, args);
    if (r.error !== null) { load.cancel(); return checked([r.error]); }
    const wrote = worldDoc(r.page);
    // The same document doesn't reload: what the frame said stands, once it has finished loading it.
    const same = wrote === before;
    if (same) load.cancel();
    const loaded = same ? up || await nextLoad(true).done : await load.done;
    if (worldDoc(page) !== wrote) return checked([MOVED]);
    const errors = loaded ? said : [...said, SLOW];
    if (errors.length) for (const e of errors.slice(0, 4)) line(e, true);
    else line("the world loaded clean");
    return checked(errors);
  };
  const offNote = addCommands([{ name: "page_send_note", title: "Send a note to your agent", group: "Connect", agent: false, answers: true,
    description: "Your agent reads it with the reply to its next step.", ask: "What should your agent know?",
    inputSchema: { type: "object", properties: { text: { type: "string" } } },
    execute: (args) => box.leave(String(field(args, "text") ?? "")) ? "It goes to your agent with its next step" : "Type a few words first" }]);
  const off = addCommands(([
    { ...READ, group: "Page", palette: false, execute: (_args, from) => {
      if (from === "agent") { Queue.offerUnsafe(seen, "read"); line("page_read: looked at the world"); }
      return looked(page, said);
    } },
    { ...READ_FILE, group: "Page", palette: false, execute: (args, from) => {
      const { path } = decodeReadFile(args);
      if (from === "agent") line(`page_read_file: ${path}`);
      return fileRead(page, path);
    } },
    // The server's own: the same POST an agent's curl makes, marked as the page's so it isn't counted as an agent.
    ...ROOM_TOOLS.map((t): Command => ({ name: t.name, title: t.title, group: "Page", description: t.description, inputSchema: t.inputSchema,
      annotations: t.annotations, palette: false, execute: (args) => fetch(`/api/r/${room}/tools/${t.name}`, { method: "POST", headers: { "content-type": "application/json", [FROM_PAGE]: "1" }, body: JSON.stringify(args ?? {}) })
        .then((r): Promise<unknown> => r.json()) })),
    ...TOOLS.map((t): Command => ({ name: t.name, title: t.title, group: "Page", description: t.description, inputSchema: inputSchema(t.schema),
      annotations: t.hints, palette: t.name in PALETTE, ask: PALETTE[t.name]?.ask, execute: (args) => call(t, args).then((r) => changed(r.error, r.page)) })),
    ...BUILD_TOOLS.map((t): Command => ({ name: t.name, title: t.title, group: "Page", description: t.description, inputSchema: inputSchema(t.schema),
      palette: false, execute: (args) => built(t, args) })),
  ] satisfies Command[]).map(carrying));
  const connect = () => connectSocket<ToPage | Hello | Built | Bye, FromPage>(() => socketUrl(room), {
    decode: (v) => check(ToPage, v) ?? check(Hello, v) ?? check(Built, v) ?? check(Bye, v),
    onMessage: (m) => {
      if ("agent" in m) { Queue.offerUnsafe(heardFrom, { agent: m.agent, ago: m.ago, live: m.live }); return; }
      if (!("name" in m)) {
        if (!("page" in m)) { Queue.offerUnsafe(heardFrom, "left"); return; }
        const built = Option.getOrNull(Schema.decodeUnknownOption(Page)(m.page));
        if (!built) return;
        // A call that comes after it waits until the page has it: one run at once (page_read most of all) would answer
        // from the world the page had before (#7147).
        const id = next++;
        ahead = new Promise<unknown>((done) => waiting.set(id, done));
        Queue.offerUnsafe(queue, { _tag: "Built", call: id, page: built });
        return;
      }
      Queue.offerUnsafe(heardFrom, { agent: null, ago: 0, live: null });
      ahead.then(() => runCommand(m.name, m.args, "agent")).then((r) => replyOf(m.id, r), (e: unknown) => ({ t: "reply" as const, id: m.id, ok: false, result: null, error: e instanceof Error ? e.message : String(e) }))
        .then((frame) => link.send(frame));
    },
    onOpen: () => Queue.offerUnsafe(online, true),
    onClose: ({ tries }) => { Queue.offerUnsafe(online, false); return Math.min(10_000, 500 * 2 ** tries); },
  });
  let link = connect();
  // A page you leave can be kept frozen for the Back button with its socket open, and an agent's call would wait on
  // it: let go on the way out, so the room builds by itself, and take the socket up again on the way back.
  const left = () => link.close();
  const returned = (e: PageTransitionEvent) => { if (e.persisted) link = connect(); };
  addEventListener("pagehide", left);
  addEventListener("pageshow", returned);
  yield* Effect.addFinalizer(() => Effect.sync(() => { off(); offNote(); link.close(); removeEventListener("message", heard); removeEventListener("pagehide", left); removeEventListener("pageshow", returned); }));
  return Agent.of({
    calls: Stream.fromQueue(queue),
    online: Stream.fromQueue(online),
    heard: Stream.fromQueue(heardFrom),
    lines: Stream.fromQueue(lines),
    seen: Stream.fromQueue(seen),
    notes: Stream.fromQueue(notes),
    report: (r) => Effect.sync(() => {
      // A new document is on its way to the frame: it isn't up until it says so.
      if (up && worldDoc(r.page) !== worldDoc(page)) up = false;
      page = r.page;
      if (r.error === null && current !== r.page) {
        current = r.page;
        try { localStorage.setItem(unsavedKey(room), "1"); } catch { /* private window */ }
        for (const w of watchers) w(r.page);
      }
      // A world too big for this browser's storage leaves no old copy behind: the server's is the one to open.
      try { localStorage.setItem(savedKey(room), JSON.stringify(r.page)); }
      catch { try { localStorage.removeItem(savedKey(room)); localStorage.removeItem(unsavedKey(room)); } catch { /* private window: kept for this visit only */ } }
      waiting.get(r.call)?.(r);
      waiting.delete(r.call);
    }),
  });
}));
