// Learning mode in the studio's rooms (#8184): a switch in the shared bar, Live or Learn. Live is the room as it always
// was. Learn stands the lessons this account can open beside the gear: the ones on this room's own gear first, which
// start where you are, then the rest of each path, which open in a tab of their own so the room and its people stay.
// The lesson card, its frame and its guide are the ones every lesson has (lesson-card.ts); this only says which to
// take, and keeps the teal frame up between them. It is this tab's own view: the others in the room see nothing of it.
import "./learning-mode.css";
import { addCommands } from "@rustybuns/util/commands";
import { icon } from "../amp/icons.ts";
import { lessonOpen, lockSay, roles, whoHere } from "../lesson-lock.ts";
import { learnDone, onLessonsDone } from "../lessons-done.ts";
import { DOOR, LEARN_PATHS, type Lesson, pathLessons } from "../paths.ts";
import type { Learning } from "./lesson-frame.ts";
import type { LessonView } from "./page-lesson.ts";

/** Kept for this tab alone, so a new visit to a room is live. */
const KEY = "qollab-studio:learning-mode";
const kept = () => { try { return sessionStorage.getItem(KEY) === "on"; } catch { return false; } };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
  const e = document.createElement(tag);
  e.className = cls; e.textContent = text;
  return e;
};

/** The lessons in the order the list has them: the ones on this room's gear, then each path without those. */
function groups(here: readonly string[]): { id: string; name: string; lessons: readonly Lesson[] }[] {
  return [
    { id: "here", name: "On this gear", lessons: LEARN_PATHS.flatMap(pathLessons).filter((l) => here.includes(l.id)) },
    ...LEARN_PATHS.map((p) => ({ id: p.id, name: p.level === "explore" ? `Explore: ${p.name}` : p.name, lessons: pathLessons(p).filter((l) => !here.includes(l.id)) })),
  ];
}

export interface LearningOptions {
  /** Where the switch goes: the bar's slot beside You. */
  into: HTMLElement;
  /** The lessons this room's own gear takes, by id. */
  here: readonly string[];
  /** Start one of them, into the room. */
  start(id: string): void;
  /** The mode went on or off, or the list was folded: the lesson card draws again. */
  changed(): void;
}

export function mountLearningMode(o: LearningOptions) {
  let on = kept(), folded = false, now: LessonView | null = null, said = "";
  /** The paths shown open: the room's own gear is, until you fold it. */
  const wide = new Map<string, boolean>([["here", true]]);

  const bar = el("div", "learn-switch");
  bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Live or Learning mode");
  const side = (ic: string, word: string, title: string, press: () => void) => {
    const b = el("button");
    b.type = "button"; b.title = title; b.setAttribute("aria-label", title);
    b.append(icon(ic, 16), el("span", "", word));
    b.addEventListener("click", () => { b.blur(); press(); }); // or Space, a key of the room's, would press it again
    bar.append(b);
    return b;
  };
  const live = side("radio", "Live", "Live mode", () => turn(false));
  // on a phone it is the only one of the two that shows, so it turns the mode off again
  const learn = side("graduation-cap", "Learn", "Learning mode", () => turn(!on));
  o.into.prepend(bar);

  const panel = el("aside", "learn-panel");
  panel.setAttribute("aria-label", "Lessons");
  document.body.append(panel);

  const open = () => groups(o.here).map((g) => ({ ...g, lessons: g.lessons.filter((l) => lessonOpen(l.id, roles())) })).filter((g) => g.lessons.length);

  function row(l: Lesson, done: boolean): HTMLElement {
    const inRoom = o.here.includes(l.id), li = el("li"), b = inRoom ? el("button") : el("a");
    if (b instanceof HTMLAnchorElement) { b.href = l.href; b.target = "_blank"; b.rel = "noopener"; }
    else { b.type = "button"; b.addEventListener("click", () => { b.blur(); o.start(l.id); }); }
    b.dataset.lesson = l.id; b.title = l.does;
    b.setAttribute("aria-label", `${l.name}, ${l.minutes} minutes${done ? ", done" : ""}${inRoom ? "" : ", opens in a new tab"}`);
    if (done) b.classList.add("done");
    if (now?.id === l.id && !now.done) b.setAttribute("aria-current", "true");
    b.append(icon(done ? "circle-check" : "circle", 18), el("span", "name", l.name), el("span", "min", `${l.minutes} min`));
    if (!inRoom) b.append(icon("external-link", 14));
    li.append(b);
    return li;
  }

  function draw() {
    live.setAttribute("aria-pressed", String(!on)); learn.setAttribute("aria-pressed", String(on));
    panel.hidden = !on || folded;
    panel.classList.toggle("in-lesson", !!now && !now.done);
    if (!on) return;
    const done = learnDone(), shown = open(), all = shown.flatMap((g) => g.lessons), count = (ls: readonly Lesson[]) => ls.filter((l) => done.includes(l.id)).length;
    said = `${count(all)} of ${all.length} done`;
    if (folded) return;
    const at = panel.querySelector(".learn-list")?.scrollTop ?? 0;
    const head = el("header"), x = el("button"), list = el("div", "learn-list"), locked = lockSay(roles());
    x.type = "button"; x.title = "Fold the list away"; x.setAttribute("aria-label", x.title); x.append(icon("x"));
    x.addEventListener("click", () => fold(true));
    head.append(icon("graduation-cap", 20), el("h2", "", "Lessons"), x);
    for (const g of shown) {
      const box = el("details"), sum = el("summary"), ol = el("ol");
      box.open = wide.get(g.id) ?? false; box.dataset.path = g.id;
      box.addEventListener("toggle", () => wide.set(g.id, box.open));
      sum.append(icon("chevron-right", 16), el("b", "", g.name), el("span", "", `${count(g.lessons)} of ${g.lessons.length}`));
      ol.append(...g.lessons.map((l) => row(l, done.includes(l.id))));
      box.append(sum, ol); list.append(box);
    }
    // not every lesson is open: why, and where to ask for the rest
    if (locked) {
      const p = el("p", "learn-more", `${locked} `), a = el("a", "", "All lessons");
      a.href = `${DOOR}#learn`; a.target = "_blank"; a.rel = "noopener";
      p.append(a); list.append(p);
    }
    panel.replaceChildren(head, list);
    list.scrollTop = at;
  }
  function fold(to: boolean) { folded = to; draw(); o.changed(); }
  function turn(to: boolean) {
    on = to; folded = false;
    try { if (on) sessionStorage.setItem(KEY, "on"); else sessionStorage.removeItem(KEY); } catch { /* no storage: this page only */ }
    if (on) document.exitPointerLock?.(); // the list is there to press
    draw(); o.changed();
  }
  const state = () => ({ on, folded, lessons: on ? open().map((g) => ({ path: g.id, lessons: g.lessons.map((l) => l.id) })) : [], done: learnDone() });

  const again = () => { draw(); if (on) o.changed(); };
  onLessonsDone(again);
  void whoHere().then(again); // which lessons are open, once the sign-in says
  addCommands([{ name: "learning_mode", title: "Learning mode on or off", group: "Qollab Studio", description: "Switches this room between Live and Learning mode, which lists the lessons you can open beside the gear. Answers with the mode and the lessons.", execute: () => { turn(!on); return state(); } }]);
  draw();

  return {
    turn, state,
    /** The lesson card's `learning`: takes the lesson on now, and says what the frame's tab reads between lessons. */
    tab(s: LessonView | null): Learning | null {
      if (s?.id !== now?.id || s?.done !== now?.done) { now = s; draw(); }
      return on ? { say: said, leave: () => turn(false), list: folded ? () => fold(false) : null } : null;
    },
  };
}
