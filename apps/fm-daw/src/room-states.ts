// What shows over a 3D room once you are in it, apart from its arrival card (the gear room's start card, the jam
// room's entry panel): three states that each look and read unlike the others, so nobody mixes up "I paused" with
// "I idled out" with "the line dropped".
//
// - Paused: Esc, a pad's Start or the pause button. A short menu: Resume first, then what the room hands in.
// - You were away: another window or tab took the mouse, or nothing was pressed for a while. One quiet line and
//   "I'm back"; any key or click comes back too.
// - Connection lost: the sesh's line dropped. Its own banner with the try count and the clock to the next try,
//   "Try now", and what happens to your changes meanwhile. It clears itself when the line is back. While it shows,
//   the pause menu and the away line wait under it, and come back when it clears.
//
// One piece for every room (src/room/main.ts, src/studio/main.ts); each room says what its menu holds and what
// resuming, coming back and trying again do.
import "./room-states.css";
import { clamp } from "@rustybuns/util";
import { icon } from "./amp/icons.ts";

/** One row of the pause menu. `detail`: drawn under the menu in place of running anything (the keys list). */
export interface PauseItem { id: string; label: string; icon: string; run?(): void; detail?(): string }

/** The line as the room's socket reports it (ui/net.ts NetStatus, with its try count and next try). */
export interface LineState { state: "connecting" | "online" | "offline" | "full"; tries?: number; retryAt?: number }

export interface RoomStatesOpts {
  /** Where the three states and the pause button go: the page's body, over every room control (the touch stick too), under the room's own dialogs. */
  parent: HTMLElement;
  /** The pause menu's rows after Resume, asked each time it opens (a row's words can change: "Leave the lesson"). */
  items(): PauseItem[];
  resume(): void;
  /** "I'm back", a key or a click while away. */
  back(): void;
  /** "Try now" on the lost line. */
  retry(): void;
  /** What happens to what you change while the line is down: said as the room really keeps it. */
  safe: string;
  /** Where the pause button sits from the left (beside what the room keeps at its top left). Default 16px. */
  buttonLeft?: string;
  /** No key, mouse or pad for this long while in the room: away (default five minutes). */
  idleMs?: number;
  /** A room dialog is over the pause menu (settings, the help card): the menu steps aside while it is. */
  coveredBy?(): boolean;
  /** Asked when idle runs out: only then is it away (in the room, not in a menu). */
  canIdle(): boolean;
  /** Idle ran out: the room lets go of the mouse; the away line is up already. */
  onIdle?(): void;
}

export interface RoomStates {
  pause(on: boolean): void;
  readonly paused: boolean;
  away(on: boolean): void;
  readonly isAway: boolean;
  /** The line's state: offline (or connecting again after it) shows the banner; online clears it. */
  line(s: LineState): void;
  readonly lineLost: boolean;
  /** Redraw the pause menu's rows (a row's words changed). */
  refresh(): void;
  /** Any input the page reads itself (a pad): pushes idle back. */
  poke(): void;
  /** The panel showing now, for a pad to move through its buttons. */
  readonly active: HTMLElement | null;
  /** The pause button, for the room to show only while you are in it. */
  readonly button: HTMLButtonElement;
  state(): { paused: boolean; away: boolean; lineLost: boolean; tries: number; shown: "paused" | "away" | "line" | null };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const iconButton = (name: string, label: string, cls: string) => {
  const b = el("button", cls);
  b.type = "button";
  b.append(icon(name, 18), el("span", "", label));
  return b;
};

export function mountRoomStates(o: RoomStatesOpts): RoomStates {
  const idleMs = o.idleMs ?? 5 * 60_000;
  let paused = false, away = false, lost = false, covered = false, tries = 0, retryAt = 0, idleAt = performance.now();
  let detailOf: string | null = null;

  // the pause menu
  const pause = el("section", "rs-pause");
  pause.setAttribute("role", "dialog");
  pause.setAttribute("aria-label", "Paused");
  pause.hidden = true;
  // the away line
  const awayEl = el("section", "rs-away");
  awayEl.setAttribute("aria-live", "polite");
  awayEl.hidden = true;
  const backBtn = iconButton("hand", "I'm back", "rs-back");
  const pill = el("div", "rs-away-pill");
  pill.append(icon("clock", 20), el("p", "rs-away-words", "You were away"), backBtn, el("small", "", "Any key or click"));
  awayEl.append(pill);
  backBtn.addEventListener("click", (e) => { e.stopPropagation(); o.back(); });
  awayEl.addEventListener("click", () => o.back());
  // the lost line
  const lineEl = el("section", "rs-line");
  lineEl.setAttribute("role", "alert");
  lineEl.hidden = true;
  const lineHead = el("p", "rs-line-head", "Connection lost. Trying again…");
  const lineClock = el("p", "rs-line-clock");
  const tryBtn = iconButton("rotate-ccw", "Try now", "rs-try");
  const lineIcon = el("span", "rs-line-icon");
  lineIcon.append(icon("wifi-off", 26));
  const lineWords = el("div", "rs-line-words");
  lineWords.append(lineHead, lineClock, el("p", "rs-line-safe", o.safe));
  lineEl.append(lineIcon, lineWords, tryBtn);
  tryBtn.addEventListener("click", () => { o.retry(); lineClock.textContent = "Trying now…"; });
  // the pause button: for touch, which has no Esc, and for anyone who looks for one
  const button = el("button", "rs-pause-btn");
  button.type = "button";
  button.title = "Pause (Esc)";
  button.setAttribute("aria-label", "Pause");
  button.append(icon("pause", 20));
  if (o.buttonLeft) button.style.left = o.buttonLeft;
  button.addEventListener("click", (e) => { e.stopPropagation(); api.pause(true); });
  o.parent.append(button, pause, awayEl, lineEl);

  function drawPause() {
    pause.replaceChildren();
    const head = el("header", "rs-pause-head");
    head.append(icon("pause", 22), el("h2", "", "Paused"));
    const list = el("div", "rs-pause-list");
    const resume = iconButton("play", "Resume", "rs-item rs-resume");
    resume.addEventListener("click", () => o.resume());
    list.append(resume);
    for (const it of o.items()) {
      const b = iconButton(it.icon, it.label, "rs-item");
      b.dataset.item = it.id;
      if (it.detail) b.setAttribute("aria-expanded", String(detailOf === it.id));
      b.addEventListener("click", () => {
        if (it.detail) { detailOf = detailOf === it.id ? null : it.id; drawPause(); pause.querySelector<HTMLElement>(`[data-item="${it.id}"]`)?.focus(); return; }
        it.run?.();
      });
      list.append(b);
    }
    pause.append(head, list);
    const open = o.items().find((it) => it.id === detailOf && it.detail);
    if (open?.detail) { const d = el("div", "rs-detail"); d.innerHTML = open.detail(); pause.append(d); }
    pause.append(el("p", "rs-pause-foot", "Esc or Start resumes"));
  }
  function show() {
    pause.hidden = !paused || lost || covered;
    awayEl.hidden = !away || lost || paused;
    lineEl.hidden = !lost;
  }
  function tick() {
    const c = !!o.coveredBy?.();
    if (c !== covered) { covered = c; show(); }
    if (lost) {
      const s = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      lineClock.textContent = retryAt === 0 ? "Trying now…" : `Try ${tries}. ${s > 0 ? `Next try in ${s} s` : "Trying now…"}`;
    }
    if (!away && !paused && !lost && performance.now() - idleAt > idleMs && o.canIdle()) { api.away(true); o.onIdle?.(); }
  }
  setInterval(tick, 500);
  const poke = () => { idleAt = performance.now(); };
  for (const t of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) addEventListener(t, poke, { passive: true, capture: true });
  // away: any key brings you back (Esc too: you were away, not asking for the menu)
  addEventListener("keydown", (e) => { if (away && !lost && !paused) { e.preventDefault(); e.stopImmediatePropagation(); o.back(); } }, { capture: true });

  const api: RoomStates = {
    pause(on) {
      if (on === paused) return;
      paused = on;
      covered = !!o.coveredBy?.();
      if (on) { away = false; detailOf = null; drawPause(); }
      show();
      if (on && !lost) pause.querySelector<HTMLElement>(".rs-resume")?.focus({ preventScroll: true });
    },
    get paused() { return paused; },
    away(on) { if (on === away) return; away = on; poke(); show(); },
    get isAway() { return away; },
    line(s) {
      const was = lost;
      if (s.state === "offline") { lost = true; tries = s.tries ?? tries + 1; retryAt = s.retryAt ?? 0; }
      else if (s.state === "online" || s.state === "full") { lost = false; tries = 0; }
      // connecting after a drop: still lost until the World answers
      if (was !== lost) { show(); tick(); if (!lost && paused) pause.querySelector<HTMLElement>(".rs-resume")?.focus({ preventScroll: true }); }
      else if (lost) tick();
    },
    get lineLost() { return lost; },
    poke,
    refresh() { if (paused) drawPause(); },
  get active() { return lost ? lineEl : paused && !covered ? pause : away ? awayEl : null; },
    button,
    state: () => ({ paused, away, lineLost: lost, tries, shown: lost ? "line" : paused ? "paused" : away ? "away" : null }),
  };
  return api;
}

// ---- a pad on a card (the arrival card or the pause menu): the d-pad or the left stick moves through its titles and
// buttons, A presses the one picked (or `fallback`); Start is the room's to read (its answer: "start") ----
const PAD_A = 0, PAD_START = 9, PAD_UP = 12, PAD_DOWN = 13;
let padStick = 0;
export function padCard(gp: { left: { y: number }; raw: number[] }, card: HTMLElement, fallback: HTMLElement | null): "start" | null {
  const dir = Math.abs(gp.left.y) > 0.5 ? Math.sign(gp.left.y) : 0, flick = dir !== padStick ? dir : 0;
  padStick = dir;
  const move = gp.raw.includes(PAD_DOWN) ? 1 : gp.raw.includes(PAD_UP) ? -1 : flick;
  const stops = [...card.querySelectorAll<HTMLElement>("summary, button, a.ghost")].filter((e) => e.getClientRects().length && !e.closest("[inert]"));
  const at = stops.findIndex((e) => e === document.activeElement);
  if (move) {
    const to = stops[at < 0 ? (move > 0 ? 0 : stops.length - 1) : clamp(at + move, 0, stops.length - 1)];
    card.classList.add("pad");
    to?.focus();
    to?.scrollIntoView({ block: "nearest" });
  }
  if (gp.raw.includes(PAD_START)) return "start";
  if (gp.raw.includes(PAD_A)) (stops[at] ?? fallback)?.click();
  return null;
}
