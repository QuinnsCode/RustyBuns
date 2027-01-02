// Making a game, one thing at a time: the game playing, and beside it only the next step (#8637). It knows no address and nothing of
// repos: whoever opens it hands it a Host, so it can live in codeSplitter (make.ts) or on a page of its own.
import { addCommands } from "@rustybuns/util/commands";
import { el } from "@rustybuns/util/dom";
import { mountPalette } from "@rustybuns/util/palette";
import { check, field } from "@rustybuns/util/guard";
import { light, type Key, type Light } from "./light.ts";
import { ASK_MS, Said, teller, type Report } from "./said.ts";
import { worldPanel, type Files } from "./world-panel.ts";

export interface Host extends Files {
  title: string;
  /** Where the game runs, for the frame. */
  play: string;
  /** Where it runs as it was when its maker last said yes to it. */
  before: string;
  /** Things to try first, in the game's own words. */
  asks: string[];
  /** Where its code is. */
  code: string;
  /** The key your agent has now. */
  key(): Promise<Key | null>;
  /** A fresh line to paste, which ends the last one's key, and where the game plays with friends (null: nowhere yet). */
  line(): Promise<{ line: string; friends: string | null }>;
  /** Something that changes whenever a file of the game does. */
  version(): Promise<string>;
  /** The files that differ from the game its maker last said yes to, and a name for the game just as it is. */
  changed(): Promise<{ changed: string[]; seen: string }>;
  /** Says yes to the game as it is, or puts it back as it was. `seen` names the one that was on the screen: a later one is refused. */
  judge(what: "keep" | "back", seen: string): Promise<void>;
  /** Passes on what the open game said of itself, for your agent to read. */
  tell(report: Report): Promise<void>;
  /** Takes the key back. */
  takeBack(): Promise<void>;
}

/** What each light says beside the game's name. */
const LIGHT: Record<Light, string> = { none: "No agent yet", waiting: "Waiting", help: "Waiting", here: "Agent here", quiet: "Agent quiet" };
/** How often it asks after the agent: often while someone waits for it, seldom after. */
const SOON_MS = 3_000, LATER_MS = 20_000;

/** The workspaces so far. Play is always there; World shows itself once the game has a place with something in it. */
type Space = "play" | "world";

export function mountMaker(root: HTMLElement, host: Host) {
  let space: Space = "play", asked = false, version = "", changed: string[] = [], seen = "", judging = false;
  /** The game from before, beside the one there is now, while its maker chooses between them. */
  let past: HTMLElement | null = null;
  let key: Key | null = null, now: Light = "none", note = "", friends: string | null = null, drawn = "", timer: ReturnType<typeof setTimeout> | undefined, gone = false;
  /** The line last made here, to copy again without ending its key. Never put on the page: it holds the key. */
  let line = "", lineMade = 0;
  /** Whether the line kept here still opens the game: its key can run out, or end from another tab, and a dead line is never copied. */
  const lives = () => !!line && now !== "none" && key?.made === lineMade;
  const dot = el("span", { className: "dot", id: "light" }), side = el("aside", { id: "next" });
  dot.setAttribute("role", "status");
  const game = (id: string, src: string, title: string) => {
    const f = el("iframe", { id, src, title });
    f.setAttribute("sandbox", "allow-scripts allow-pointer-lock");
    f.setAttribute("allow", "autoplay; fullscreen; gamepad");
    return f;
  };
  const frame = game("game", host.play, host.title), two = el("div", { className: "two" }, el("figure", {}, el("figcaption", { textContent: "Now" }), frame), side);
  const tabs = el("nav", { hidden: true });
  tabs.setAttribute("aria-label", "Workspaces");
  const find = el("button", { type: "button", id: "find", textContent: "Find anything", title: "Find anything (Cmd or Ctrl and K)" });
  root.replaceChildren(el("header", {}, el("b", { textContent: host.title }), tabs, dot, find), two);

  const put = async (text: string, said: string) => {
    try { await navigator.clipboard.writeText(text); note = said; } catch { note = "The browser wouldn't copy it. Press the button again."; }
    draw();
  };
  /** Copies the line. The first press makes it; a press after that copies the same one, so an agent already at work keeps its key. */
  async function copyLine(fresh = false) {
    if (!lives() || fresh) {
      note = "Making it…"; draw();
      try { ({ line, friends } = await host.line()); } catch (e) { note = e instanceof Error ? e.message : String(e); return draw(); }
      await look(); lineMade = key?.made ?? 0; draw();
      rest(); // Someone is waiting now, so the long wait already running gives way to the short one.
    }
    await put(line, "Copied. It opens this one game, so keep it to yourself.");
  }
  async function takeBack() {
    try { await host.takeBack(); line = ""; note = "Taken back. That agent can't change your game any more."; } catch (e) { note = e instanceof Error ? e.message : String(e); }
    await look(); draw();
  }

  const button = (text: string, onclick: () => void, className = "") => el("button", { type: "button", textContent: text, onclick, className });
  const p = (text: string, className = "") => el("p", { textContent: text, className });
  /** Puts the game from before beside the one there is now, or takes it away again. The one there is now plays on. */
  function compare(on: boolean) {
    if (on === !!past) return;
    if (on) two.prepend(past = el("figure", {}, el("figcaption", { textContent: "Before" }), game("before", host.before, `${host.title}, as it was`)));
    else { past?.remove(); past = null; }
    two.classList.toggle("compare", on);
    note = ""; draw();
  }
  /** Before and after is in Play, so from anywhere else it goes there first. */
  const see = () => { go("play"); compare(true); };
  async function judge(what: "keep" | "back") {
    if (judging) return;
    judging = true; note = what === "keep" ? "Keeping it…" : "Putting it back…"; draw();
    let said = "";
    try {
      await host.judge(what, seen);
      compare(false); changed = [];
      said = what === "keep" ? "Kept. This is your game now." : "It's back as it was. Tell your agent what was wrong, so its next try is better.";
    } catch (e) { said = e instanceof Error ? e.message : String(e); }
    judging = false; version = ""; await look(); note = said; draw();
  }

  /** The one next step for where things stand. */
  function step(): Node[] {
    if (past) return [
      el("h2", { textContent: "Which one stays?" }), p("Play them both. Your agent's change is in the one marked Now."),
      el("div", { className: "row" }, button("Keep the new one", () => void judge("keep"), "go"), button("Put the old one back", () => void judge("back")), button("Not sure yet", () => compare(false))),
    ];
    if (changed.length) return [
      el("h2", { textContent: "Your game changed" }), p("See it next to how it was, then choose which one stays."),
      button("See before and after", see, "go"), p("Or keep talking to your agent. It all adds up until you choose.", "dim"),
    ];
    if (now === "none") return [el("h2", { textContent: "Bring your agent" }), p("Paste one line to Claude Code, Codex, or any AI that can run commands."), button("Copy the line", () => void copyLine(), "go"), p("It opens this game only, for a week.", "dim")];
    if (now === "waiting" || now === "help") return [
      el("h2", { textContent: "Paste it to your agent" }), p("This page says so when it arrives."),
      // A page opened again no longer has the line (the server keeps only its hash), so another is made, and the last one ends.
      button(lives() ? "Copy it again" : "Copy a new line", () => void copyLine(), lives() ? "" : "go"),
      ...(now === "help" ? [p("Nothing yet. Check that you pasted the whole line, and that your AI can run commands. One that only chats can't change a game.")] : []),
    ];
    return [
      el("h2", { textContent: now === "here" ? "Your agent is here" : "Your agent has gone quiet" }),
      p(now === "here" ? "Tell it what you want. The game changes here when it saves." : "Talk to it and it carries on. Its key still works."),
      ...(host.asks.length ? [p("Or try one of these. A tap copies it.", "dim"), ...host.asks.map((a) => button(a, () => void put(a, "Copied. Paste it to your agent."), "ask"))] : []),
    ];
  }
  const world = worldPanel(host, (words) => { note = words; draw(); }, () => draw());
  /** Opens a workspace. World asks the game to move its menu out of the way, so the place can be seen. */
  function go(to: Space) {
    if (to === space) return;
    compare(false);
    space = to; note = "";
    if (to === "world") asked = true;
    frame.src = `${host.play}${to === "world" ? "#look" : "#"}`;
    draw();
  }
  function drawTabs() {
    const open: Space[] = world.has() && (asked || world.began()) ? ["play", "world"] : ["play"];
    if (!open.includes(space)) go("play");
    tabs.hidden = open.length < 2;
    if (tabs.childElementCount !== open.length) tabs.replaceChildren(...open.map((s) => button(s === "play" ? "Play" : "World", () => go(s))));
    [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", String(open[i] === space)));
  }
  function draw() {
    if (gone) return;
    now = light(key, Date.now());
    dot.className = `dot ${now}`;
    if (dot.textContent !== LIGHT[now]) dot.textContent = LIGHT[now];
    drawTabs();
    // Redrawn only when something changed, so a button keeps its focus.
    const want = JSON.stringify([space, now, note, friends, lives(), !!past, changed.length > 0, space === "world" && world.key()]);
    if (want === drawn) return;
    drawn = want;
    const said = p(note, "said");
    said.setAttribute("role", "status");
    side.className = space;
    side.replaceChildren(...(space === "world" ? [...(changed.length ? [button("Your game changed. See before and after", see)] : []), ...world.draw()] : step()), ...(space === "play" && friends && (now === "here" || now === "quiet") ? [el("a", { href: friends, target: "_blank", rel: "noopener", textContent: "Play with friends" })] : []), said);
  }
  async function look() {
    // Out of reach: what was known stands, and time alone turns "here" into "quiet".
    try { key = await host.key(); } catch { /* asked again below */ }
    // Your agent (or you, in another tab) saved something: the place may be new, or changed.
    try { const v = await host.version(); if (v !== version) { ({ changed, seen } = await host.changed()); version = v; await world.look(); if (!changed.length && !judging) compare(false); } } catch { /* asked again below */ }
    draw();
  }
  const again = async () => {
    if (document.visibilityState === "visible") await look();
    rest();
  };
  /** Asks again after the wait that fits where things stand, in place of any wait already running. */
  function rest() {
    clearTimeout(timer);
    if (!gone) timer = setTimeout(again, now === "waiting" || now === "help" ? SOON_MS : LATER_MS);
  }

  // The game can reach nobody, so the page asks it how it is and passes that on, while an agent has a key to read it with.
  const telling = teller();
  let sending = false;
  const heard = (e: MessageEvent) => { const said = e.source === frame.contentWindow ? check(Said, field(e.data, "said")) : null; if (said) telling.heard(said); };
  addEventListener("message", heard);
  const asking = setInterval(() => {
    if (document.visibilityState !== "visible" || !key) return telling.rest();
    const report = sending ? null : telling.tick(Date.now());
    // The frame has no origin to name. The question says nothing, and the answer comes back only from this frame.
    frame.contentWindow?.postMessage({ ask: "play-now" }, "*");
    if (!report) return;
    sending = true;
    void host.tell(report).catch(() => telling.lost()).finally(() => { sending = false; });
  }, ASK_MS);

  const open = (to: string) => { location.href = to; };
  const off = addCommands([
    // Keys are the person's to hand out and take back, never an agent's (tokens.ts).
    { name: "maker_copy_line", title: "Copy a new line for an agent", group: "Agent", agent: false, description: "Make a new line to paste to an AI. The last line's key stops working.", execute: async () => { await copyLine(true); return { copied: true }; } },
    { name: "maker_take_back", title: "Take my agent's key back", group: "Agent", agent: false, description: "End the key the last line holds, so that agent can't change the game any more.", execute: async () => { await takeBack(); return { light: now }; } },
    { name: "maker_state", title: "Is my agent here?", group: "Agent", description: "The game's name, the light (none, waiting, help, here or quiet) and when the agent was last heard.", annotations: { readOnlyHint: true }, execute: () => state() },
    { name: "maker_compare", title: "See before and after", group: "Play", agent: false, description: "Put the game as it was beside the game as it is, and choose which one stays.", execute: async () => { await look(); if (changed.length) see(); else { note = "Nothing has changed since you last chose."; draw(); } return { changed: changed.length }; } },
    { name: "maker_world", title: "Put a house or a tree in the world", group: "World", description: "Open the World workspace: the time of day, and the things standing in the game's place. Answers with them.", execute: async () => { await world.look(); if (!world.has()) { note = "This game has no place yet. Ask your agent to give it one."; draw(); return { place: null }; } go("world"); return world.state(); } },
    { name: "maker_code", title: "View the code", group: "More", description: "Open this game's code.", execute: () => open(host.code) },
  ]);
  const palette = mountPalette();
  find.onclick = () => palette.open();
  const state = () => ({ title: host.title, space, changed, comparing: !!past, world: world.state(), light: now, heard: key?.heard ?? null, asks: host.asks, friends });
  draw();
  void again();
  return { state, look, stop() { gone = true; clearTimeout(timer); clearInterval(asking); removeEventListener("message", heard); off(); } };
}
