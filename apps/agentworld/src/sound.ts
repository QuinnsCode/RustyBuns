// The page's sound switch: chimes, a game's notes and a land's tune, in your world's frame and in Agent Galaxy. On until
// you turn it off, and remembered here; a sealed frame keeps nothing and is only told on or off (kit.ts).
import type { Command } from "@rustybuns/util/commands";

const KEY = "agentworld:sound";
let on = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } })();
// While the galaxy is up your own world's frame, still running behind it, keeps quiet.
let covered = false;
const watching = new Set<() => void>();
const tell = () => { for (const f of watching) f(); };

export const soundOn = () => on;
/** What a world's frame is told. */
export const frameSound = () => on && !covered;
export function setSound(next: boolean) {
  on = next;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* storage off: for this visit */ }
  tell();
}
export function coverFrames(by: boolean) { covered = by; tell(); }
/** Hear each change; answers how to stop. */
export function onSound(f: () => void) { watching.add(f); return () => void watching.delete(f); }

/** Lucide's volume-2 and volume-x. */
const icon = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/>${d}</svg>`;
const LOUD = icon('<path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>'), HUSHED = icon('<path d="m22 9-6 6"/><path d="m16 9 6 6"/>');

/** The switch as a button in `host`; answers how to take it away. */
export function soundButton(host: Element): () => void {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "sound-switch";
  b.setAttribute("aria-label", "Sound");
  const draw = () => { b.innerHTML = on ? LOUD : HUSHED; b.setAttribute("aria-pressed", String(on)); b.title = on ? "Turn the sound off" : "Turn the sound on"; };
  draw();
  b.addEventListener("click", () => setSound(!on));
  const stop = onSound(draw);
  host.append(b);
  return () => { stop(); b.remove(); };
}

export const soundCommand: Command = {
  name: "page_sound", title: "Sound on or off", group: "World", agent: false, answers: true,
  description: "Turns chimes, game notes and tunes on or off, in your world and in the galaxy. This browser remembers it.",
  execute: () => { setSound(!on); return on ? "Sound on" : "Sound off"; },
};
