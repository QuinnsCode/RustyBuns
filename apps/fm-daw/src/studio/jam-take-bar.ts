// The jam room's Jam | Record switch (jam-take.ts does the work): always on screen while you're in the room. Jam shows
// Keep that and how far back it reaches; Record shows a red light and a clock ticking up from the first bar (counting
// in first). After a take, Open in QDAW. One tap, \ on the keys, Start on a gamepad.
import "./jam-take.css";
import { icon } from "../amp/icons.ts";
import { stamp } from "../dj/record.ts";
import { TAPE_MINUTES } from "./jam-take.ts";

export interface TakeBarState {
  /** Recording the room now (yours or someone else's Record), and who started it ("" you). */
  rec: boolean; by: string;
  /** Beats of count-in left (0: recording, or not recording). */
  countIn: number;
  /** Seconds since Record's first bar. */
  seconds: number;
  /** QDAW's page: once there is a take, and always while you're sat on one of its tracks. */
  open: string | null;
}

export interface TakeBar { paint(s: TakeBarState): void; show(on: boolean): void; readonly el: HTMLElement }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
};

export function mountTakeBar(host: HTMLElement, on: { jam(): void; record(): void; keep(): void }): TakeBar {
  const jam = el("button", "tb-jam", icon("guitar"), el("span", "tb-word", "Jam"));
  const rec = el("button", "tb-rec", icon("circle-dot"), el("span", "tb-word", "Record"), el("kbd", "tb-key", "\\"));
  jam.type = rec.type = "button";
  jam.title = "Jam: play freely. QDAW keeps the last few minutes, so Keep that saves what you just played (\\ or Start switches)";
  rec.title = "Record: arms each player's track, counts in a bar and records until you press Jam (\\ or Start switches)";
  const swap = el("div", "tb-switch", jam, rec);
  swap.setAttribute("role", "group");
  swap.setAttribute("aria-label", "Jam or Record");
  const light = el("span", "tb-light"), clock = el("b", "tick tb-clock"), who = el("span", "tb-who");
  light.setAttribute("aria-hidden", "true");
  clock.setAttribute("aria-label", "Time recorded");
  const live = el("span", "tb-live", light, clock, who);
  const keep = el("button", "tb-keep", icon("save"), el("span", "tb-word", "Keep", el("span", "tb-that", " that")), el("small", "tb-reach", el("span", "tb-last", "last "), `${TAPE_MINUTES} min`));
  keep.type = "button";
  keep.title = `Keep that: what was played in the last ${TAPE_MINUTES} minutes (notes, everyone's), as a take on each player's track in QDAW`;
  const open = el("a", "tb-open", icon("audio-waveform"), el("span", "tb-word", "Open in QDAW"));
  open.title = "This sesh on QDAW's page, every track laid out; its Back to the room brings you back to this seat";
  const bar = el("div", "take-bar", swap, live, keep, open);
  bar.id = "take-bar";
  bar.hidden = true;
  host.append(bar);
  for (const b of [jam, rec, keep]) b.addEventListener("mousedown", (e) => e.stopPropagation());
  jam.addEventListener("click", () => on.jam());
  rec.addEventListener("click", () => on.record());
  keep.addEventListener("click", () => on.keep());
  let was = "";
  return {
    el: bar,
    show(v) { bar.hidden = !v; },
    paint(s) {
      const key = JSON.stringify(s);
      if (key === was) return;
      was = key;
      bar.dataset.mode = s.rec ? "rec" : "jam";
      jam.setAttribute("aria-pressed", String(!s.rec));
      rec.setAttribute("aria-pressed", String(s.rec));
      live.hidden = !s.rec;
      // up to a bar to reach the top of one, then the count-in bar: In 4, 3, 2, 1 with its clicks
      clock.textContent = s.countIn > 4 ? "Get set" : s.countIn > 0 ? `In ${s.countIn}` : stamp(s.seconds);
      who.textContent = s.by ? `${s.by} records` : "";
      who.hidden = !s.by;
      keep.hidden = s.rec;
      open.hidden = !s.open || s.rec;
      if (s.open) open.href = s.open;
    },
  };
}
