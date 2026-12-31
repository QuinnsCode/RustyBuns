// Making a game, one thing at a time: the game playing, and beside it only the next step (#8637). It knows no address and nothing of
// repos: whoever opens it hands it a Host, so it can live in codeSplitter (make.ts) or on a page of its own.
import { addCommands } from "@rustybuns/util/commands";
import { el } from "@rustybuns/util/dom";
import { mountPalette } from "@rustybuns/util/palette";
import { light, type Key, type Light } from "./light.ts";

export interface Host {
  title: string;
  /** Where the game runs, for the frame. */
  play: string;
  /** Things to try first, in the game's own words. */
  asks: string[];
  /** Where its code is. */
  code: string;
  /** The key your agent has now. */
  key(): Promise<Key | null>;
  /** A fresh line to paste, which ends the last one's key, and where the game plays with friends (null: nowhere yet). */
  line(): Promise<{ line: string; friends: string | null }>;
  /** Takes the key back. */
  takeBack(): Promise<void>;
}

/** What each light says beside the game's name. */
const LIGHT: Record<Light, string> = { none: "No agent yet", waiting: "Waiting", help: "Waiting", here: "Agent here", quiet: "Agent quiet" };
/** How often it asks after the agent: often while someone waits for it, seldom after. */
const SOON_MS = 3_000, LATER_MS = 20_000;

export function mountMaker(root: HTMLElement, host: Host) {
  let key: Key | null = null, now: Light = "none", note = "", friends: string | null = null, drawn = "", timer: ReturnType<typeof setTimeout> | undefined, gone = false;
  /** The line last made here, to copy again without ending its key. Never put on the page: it holds the key. */
  let line = "", lineMade = 0;
  /** Whether the line kept here still opens the game: its key can run out, or end from another tab, and a dead line is never copied. */
  const lives = () => !!line && now !== "none" && key?.made === lineMade;
  const dot = el("span", { className: "dot", id: "light" }), side = el("aside", { id: "next" });
  dot.setAttribute("role", "status");
  const frame = el("iframe", { id: "game", src: host.play, title: host.title });
  frame.setAttribute("sandbox", "allow-scripts allow-pointer-lock");
  frame.setAttribute("allow", "autoplay; fullscreen; gamepad");
  const find = el("button", { type: "button", id: "find", textContent: "Find anything", title: "Find anything (Cmd or Ctrl and K)" });
  root.replaceChildren(el("header", {}, el("b", { textContent: host.title }), dot, find), el("div", { className: "two" }, frame, side));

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
  /** The one next step for where things stand. */
  function step(): Node[] {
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
  function draw() {
    if (gone) return;
    now = light(key, Date.now());
    dot.className = `dot ${now}`;
    if (dot.textContent !== LIGHT[now]) dot.textContent = LIGHT[now];
    // Redrawn only when something changed, so a button keeps its focus.
    const want = JSON.stringify([now, note, friends, lives()]);
    if (want === drawn) return;
    drawn = want;
    const said = p(note, "said");
    said.setAttribute("role", "status");
    side.replaceChildren(...step(), ...(friends && (now === "here" || now === "quiet") ? [el("a", { href: friends, target: "_blank", rel: "noopener", textContent: "Play with friends" })] : []), said);
  }
  async function look() {
    // Out of reach: what was known stands, and time alone turns "here" into "quiet".
    try { key = await host.key(); } catch { /* asked again below */ }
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

  const open = (to: string) => { location.href = to; };
  const off = addCommands([
    // Keys are the person's to hand out and take back, never an agent's (tokens.ts).
    { name: "maker_copy_line", title: "Copy a new line for an agent", group: "Agent", agent: false, description: "Make a new line to paste to an AI. The last line's key stops working.", execute: async () => { await copyLine(true); return { copied: true }; } },
    { name: "maker_take_back", title: "Take my agent's key back", group: "Agent", agent: false, description: "End the key the last line holds, so that agent can't change the game any more.", execute: async () => { await takeBack(); return { light: now }; } },
    { name: "maker_state", title: "Is my agent here?", group: "Agent", description: "The game's name, the light (none, waiting, help, here or quiet) and when the agent was last heard.", annotations: { readOnlyHint: true }, execute: () => state() },
    { name: "maker_code", title: "View the code", group: "More", description: "Open this game's code.", execute: () => open(host.code) },
  ]);
  const palette = mountPalette();
  find.onclick = () => palette.open();
  const state = () => ({ title: host.title, light: now, heard: key?.heard ?? null, asks: host.asks, friends });
  draw();
  void again();
  return { state, look, stop() { gone = true; clearTimeout(timer); off(); } };
}
