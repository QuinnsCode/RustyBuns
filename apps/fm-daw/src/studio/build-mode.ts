// Build the room (the room card's Setup tab, the owner's alone): the room as a model that is put together in front of
// you. Place first, then Speakers, then what their tops sit on (out of doors only: a room indoors has its own). A pick
// swaps it in on the model straight away (build-view.ts `swap`); nothing reaches the room until the last step's Build
// it, which hands the whole plan over at once, so everyone in the room moves one time. Closing leaves the room as it was.
import "./build-mode.css";
import { SYSTEM_IDS, SYSTEMS, type SystemId } from "@rustybuns/gear";
import { clamp } from "@rustybuns/util";
import { homeStar, homeStudio, withStar } from "../home-star.ts";
import { TOPS, type Tops } from "../project.ts";
import { homeFirst } from "../you.ts";
import { BuildView } from "./build-view.ts";
import type { Studio } from "./door.ts";
import type { Answer } from "./jam.ts";
import { reducedMotion } from "./lesson-guide.ts";
import { roomRig, withRig } from "./pa-room.ts";
import { sideways } from "./picker.ts";
import { LIVE_ROOM } from "./rooms/index.ts";
import { RIG_LINES, row, studioLine, TOPS_WORDS } from "./settings.ts";

/** What the room is made of: its studio, and out of doors its rig (null: the one the place comes with) and its tops. */
export interface Plan { studio: string; rig: SystemId | null; tops: Tops }
export interface BuildDeps {
  studios(): Studio[];
  /** The room as it stands. */
  now(): Plan;
  /** Make the room this, for everyone in it. */
  build(plan: Plan): Answer;
}
type Step = "place" | "speakers" | "tops";
const STEPS: Record<Step, string> = { place: "Place", speakers: "Speakers", tops: "Tops" };
const TOPS_LINES: Record<Tops, string> = { subs: "Stacked straight on the bass boxes", pole: "Up on a pole, over people's heads", stands: "On tripods beside the bass boxes" };

// lucide (ISC): x, lock
const icon = (d: string) => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const X = icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');
const LOCK = icon('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>');

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const button = (cls: string) => { const b = el("button", cls); b.type = "button"; return b; };

export type BuildMode = ReturnType<typeof mountBuild>;
export function mountBuild(d: BuildDeps) {
  const dialog = el("dialog", "bm");
  dialog.id = "room-build";
  dialog.setAttribute("aria-label", "Build the room");
  const top = el("header", "bm-top"), shut = button("bm-shut"), canvas = el("canvas", "bm-view"), dock = el("div", "bm-dock");
  shut.innerHTML = X; shut.title = "Close, leaving the room as it was"; shut.setAttribute("aria-label", shut.title);
  top.append(el("h2", "", "Build the room"), shut);
  canvas.setAttribute("aria-label", "The room you are building: drag to turn it");
  const steps = el("div", "bm-steps"), cards = el("div", "bm-cards"), foot = el("div", "bm-foot"), why = el("p", "bm-why"), lock = button("bm-lock");
  why.setAttribute("role", "status");
  cards.setAttribute("role", "group");
  foot.append(why, lock);
  dock.append(steps, cards, foot);
  dialog.append(top, canvas, dock);
  document.body.append(dialog);
  sideways(cards);

  let view: BuildView | null = null, plan: Plan = d.now(), at: Step = "place", locked = new Set<Step>(), sent = false;
  const place = () => d.studios().find((s) => s.id === plan.studio);
  const def = () => place()?.def ?? LIVE_ROOM;
  /** The rig standing in the model: the one picked, else the one the place comes with. */
  const rig = (): SystemId => plan.rig ?? roomRig(def()).id;
  /** The steps this place has: speakers are picked out of doors only. */
  const route = (): Step[] => (def().outdoor ? ["place", "speakers", "tops"] : ["place"]);
  const last = () => route().at(-1) === at;
  const picked = (s: Step) => (s === "place" ? def().name : s === "speakers" ? SYSTEMS[rig()].name : TOPS_WORDS[plan.tops]);

  const draw = (what: "room" | "stacks") => view?.swap(withRig(def(), plan.rig, plan.tops), what, reducedMotion());
  /** Bring the card picked into view along the row. */
  const reveal = () => cards.querySelector("[aria-pressed=true].set-row")?.scrollIntoView({ block: "nearest", inline: "center" });
  function choose(next: Partial<Plan>) {
    if (sent) return;
    const was = plan;
    plan = { ...plan, ...next };
    // another place: what was locked in after it is open again
    if (was.studio !== plan.studio) { locked = new Set(); draw("room"); }
    else if (was.rig !== plan.rig || was.tops !== plan.tops) { locked.delete(at); draw("stacks"); }
    render();
    reveal();
  }
  function go(to: Step) {
    if (sent || !route().includes(to)) return;
    const from = at;
    at = to;
    // the camera goes in on the speakers, and back out for the place
    if ((from === "place") !== (to === "place")) view?.look(to === "place" ? "room" : "stacks", reducedMotion());
    cards.scrollLeft = 0;
    render();
    reveal();
  }
  function lockIn() {
    if (sent) return;
    locked.add(at);
    const next = route()[route().indexOf(at) + 1];
    if (next) return go(next);
    const now = d.now();
    if (plan.studio === now.studio && (!def().outdoor || (rig() === now.rig && plan.tops === now.tops))) return dialog.close();
    const r = d.build(plan);
    if (!r.ok) { render(); why.textContent = r.why; return; }
    sent = true;
    render();
    why.textContent = "Moving everyone in";
  }

  function render() {
    const on = route();
    steps.replaceChildren(...on.map((s, i) => {
      const b = button("bm-step"), n = el("span", "bm-n", String(i + 1)), words = el("span", "bm-words");
      b.dataset.step = s;
      if (s === at) b.setAttribute("aria-current", "step");
      if (locked.has(s)) { b.classList.add("in"); n.innerHTML = LOCK; b.setAttribute("aria-label", `${STEPS[s]}: ${picked(s)}, locked in`); }
      words.append(el("b", "", STEPS[s]), el("small", "", picked(s)));
      b.append(n, words);
      b.addEventListener("click", () => go(s));
      return b;
    }));
    const keep = cards.scrollLeft, held = cards.contains(document.activeElement);
    cards.setAttribute("aria-label", STEPS[at]);
    cards.replaceChildren(...(at === "place"
      ? homeFirst(d.studios(), homeStudio(), (s) => s.id).map((s) => withStar(row(s.name, studioLine(s), s.id === plan.studio, () => choose({ studio: s.id })), homeStar(s.id, s.name, render), true))
      : at === "speakers" ? SYSTEM_IDS.map((id) => row(SYSTEMS[id].name, RIG_LINES[id], id === rig(), () => choose({ rig: id })))
      : TOPS.map((t) => row(TOPS_WORDS[t], TOPS_LINES[t], t === plan.tops, () => choose({ tops: t })))));
    cards.scrollLeft = keep;
    if (held) cards.querySelector<HTMLElement>(".set-row[aria-pressed=true]")?.focus({ preventScroll: true });
    lock.innerHTML = LOCK;
    lock.append(el("span", "", last() ? "Build it" : "Lock it in"));
    lock.disabled = sent;
    why.textContent = on.length === 1 ? "This place has its own speakers" : last() ? "Everyone in the room moves with you" : "";
  }
  /** The next or last card along, picked. */
  function turn(by: number) {
    const list = [...cards.querySelectorAll<HTMLElement>(".set-row")], i = list.findIndex((b) => b.getAttribute("aria-pressed") === "true");
    const to = list[clamp(i + by, 0, list.length - 1)];
    to?.focus({ preventScroll: true });
    to?.click();
    reveal();
  }

  // the room's keys (walk, play, Esc into the room) stay out of it while it's open; left and right turn the cards
  dialog.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") e.stopPropagation();
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by || !cards.contains(document.activeElement)) return;
    e.preventDefault();
    turn(by);
  });
  dialog.addEventListener("keyup", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
  // once it's sent the page is about to load the new room
  dialog.addEventListener("cancel", (e) => { if (sent) e.preventDefault(); });
  shut.addEventListener("click", () => { if (!sent) dialog.close(); });
  lock.addEventListener("click", lockIn);
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!view?.busy) view?.orbit((drag.x - e.clientX) * 0.006, (e.clientY - drag.y) * 0.004);
    drag = { x: e.clientX, y: e.clientY };
  });
  for (const t of ["pointerup", "pointercancel"] as const) canvas.addEventListener(t, () => { drag = null; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (!view?.busy) view?.orbit(0, 0, e.deltaY > 0 ? 1.08 : 0.92); }, { passive: false });

  return {
    open() {
      if (dialog.open) return;
      document.exitPointerLock?.();
      plan = d.now(); at = "place"; locked = new Set(); sent = false;
      dialog.showModal();
      // no WebGL to spare: the steps still work, with no model over them
      if (!view) try { view = new BuildView(canvas, true); } catch { canvas.style.visibility = "hidden"; }
      render();
      reveal();
      cards.querySelector<HTMLElement>(".set-row[aria-pressed=true]")?.focus({ preventScroll: true });
      draw("room");
    },
    isOpen: () => dialog.open,
    /** What a gamepad drives: the dialog it walks (room-states.ts padCard), the bumpers' turn, and Start's lock. */
    dialog, turn, lockIn,
    /** For the harness: the step it's on, the plan as picked, what's locked in, and whether the model is still going up. */
    state: () => ({ open: dialog.open, step: at, plan: { ...plan, rig: def().outdoor ? rig() : null }, locked: [...locked], busy: view?.busy ?? false }),
  };
}
