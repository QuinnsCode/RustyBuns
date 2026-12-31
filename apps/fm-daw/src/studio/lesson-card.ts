// The lesson you are in, as a card at the top left: its steps ticked off as the gear says so, the next one to do, and,
// when something is in the way, what and why. Leave any time: nothing is undone. Done, it says what you made is yours.
// The jam room's setup lessons (lessons.ts) start from its ? card; a BUILD sector's page (page-lesson.ts) offers its
// own with a round cap button while none is on. Redrawn only when what it says changes. A course lesson (paths.ts)
// opens on its "You will learn" points until a step goes green, and ends on "You can now" and a link to the next one;
// finishing it marks it done for the door's Learn card (lessons-done.ts). Someone it isn't open to does the first half
// of its steps, then the lesson is left and the card asks what they want to learn (lesson-lock.ts, ask-lessons.ts).
import "./help.css";
import "./lesson-card.css";
import { icon } from "../amp/icons.ts";
import { type Guide, pageGuide } from "./lesson-guide.ts";
import type { LessonView } from "./page-lesson.ts";
import { LESSONS, lessonOf, nextLesson } from "../paths.ts";
import { askForLessons } from "../ask-lessons.ts";
import { lessonDoor, lessonHref, roles, rolesRead, taste, tasteSteps, whoHere } from "../lesson-lock.ts";
import { markLessonDone } from "../lessons-done.ts";
import { type Learning, mountLessonFrame } from "./lesson-frame.ts";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** What the card shows: any lesson that answers its state and can be left. */
export type LessonHost = { state(): LessonView | null; leave(): void };
export type CardOptions = {
  /** What the card says once every step is done. */
  done?: string;
  /** A page's own lesson, offered by a cap button while no lesson is on; with several, the cap opens a list of them. */
  offer?: Offer | readonly Offer[];
  /** Pinned to the window's corner (a page with no HUD of its own) rather than inside `parent`. */
  float?: boolean;
  /** A room's Learning mode (learning-mode.ts), told the lesson on now: what the frame's tab says between lessons, null with the mode off. */
  learning?: (now: LessonView | null) => Learning | null;
  /** What takes you to a step's target (lesson-guide.ts): the page guide's ring unless the room flies its camera. */
  guide?: Guide;
};
type Offer = { title: string; start(): void };

export function mountLessonCard(parent: HTMLElement, lessons: LessonHost, o: CardOptions = {}) {
  const box = el("aside", o.float ? "lesson-float" : undefined);
  box.id = "lesson"; box.hidden = true;
  box.setAttribute("aria-live", "polite");
  const offers: readonly Offer[] = !o.offer ? [] : "title" in o.offer ? [o.offer] : o.offer;
  const ask = offers.length ? el("button", `lesson-ask${o.float ? " lesson-float" : ""}`) : null;
  const menu = offers.length > 1 ? el("div", `lesson-menu${o.float ? " lesson-float" : ""}`) : null;
  const begin = (f: Offer) => { if (menu) menu.hidden = true; f.start(); card.frame(); };
  if (ask) {
    ask.type = "button"; ask.title = menu ? "Lessons on this page" : `Lesson: ${offers[0].title}`; ask.setAttribute("aria-label", ask.title);
    ask.append(icon("graduation-cap"));
    ask.addEventListener("click", () => { if (menu) menu.hidden = !menu.hidden; else begin(offers[0]); });
  }
  if (menu) {
    menu.hidden = true; menu.setAttribute("role", "menu");
    for (const f of offers) {
      const b = el("button", undefined, f.title);
      b.type = "button"; b.setAttribute("role", "menuitem");
      b.addEventListener("click", () => begin(f));
      menu.append(b);
    }
  }
  parent.append(box, ...(ask ? [ask] : []), ...(menu ? [menu] : []));
  // lesson mode round the whole view, with its own Leave
  const framed = mountLessonFrame(() => { lessons.leave(); card.frame(); });
  let said = "";
  const guide = o.guide ?? pageGuide();
  let aimed = "", seen: string | null = null;

  /** The guide follows the lesson: to each new step's target, and a hint when the step says something is in the way. */
  function steer(s: LessonView | null) {
    if (!s || s.done) { if (aimed) guide.clear(); aimed = ""; seen = null; return; }
    const why = s.steps[s.next]?.why ?? null, t = `${s.id}|${s.next}|${s.target ?? ""}`;
    if (t !== aimed) { aimed = t; guide.go(s, false); }
    else if (why && why !== seen) guide.hint(why);
    seen = why;
  }

  /** The course lesson a free look has run out on, while the card asks. */
  let ended: LessonView | null = null;
  /** Whether the look at this lesson is over: half its steps done, or no free look left for it. Not before the sign-in has answered. */
  function lookOver(s: LessonView): boolean {
    if (s.done || !lessonOf(s.id)) return false;
    if (!rolesRead()) { void whoHere().then(() => card.frame()); return false; }
    const door = lessonDoor(s.id, roles());
    if (door === "taste") taste(s.id);
    return door === "locked" || (door === "taste" && s.steps.filter((st) => st.done).length >= tasteSteps(s.steps.length));
  }
  function askCard(s: LessonView): void {
    const head = el("header"), x = el("button", "lesson-x");
    x.type = "button"; x.title = "Close: what you made stays"; x.setAttribute("aria-label", "Close"); x.append(icon("x"));
    x.addEventListener("click", () => { ended = null; card.frame(); });
    head.append(icon("graduation-cap"), el("b", undefined, s.title), x);
    box.replaceChildren(head, askForLessons(s.id, "setup", lessonDoor(s.id, roles()) === "taste"));
  }

  const card = {
    /** Show me: the guide takes you to the next step's target again (the card's button, a room's key or pad button). */
    show() { const now = lessons.state(); if (now && !now.done) guide.go(now, true); },
    /** The card for the lesson as it stands, or hidden with none on (each frame, or after each change). */
    frame() {
      let s = lessons.state();
      if (s && lookOver(s)) { ended = s; lessons.leave(); s = null; }
      else if (s) ended = null;
      const mode = o.learning?.(s) ?? null;
      const key = (ended ? `ended ${ended.id}` : JSON.stringify(s)) + (mode ? ` ${mode.say} ${!!mode.list}` : "");
      if (key === said) return;
      said = key;
      steer(s);
      framed.show(s, mode);
      box.hidden = !s && !ended;
      if (ask) ask.hidden = !box.hidden;
      if (menu && s) menu.hidden = true;
      if (!s) return ended ? askCard(ended) : box.replaceChildren();
      const head = el("header"), x = el("button", "lesson-x");
      x.type = "button"; x.title = "Leave the lesson: what you made stays"; x.setAttribute("aria-label", "Leave the lesson");
      x.append(icon("x"));
      x.addEventListener("click", () => { lessons.leave(); card.frame(); });
      head.append(icon("graduation-cap"), el("b", undefined, s.title), x);
      const ol = el("ol");
      s.steps.forEach((st, i) => {
        const li = el("li", st.done ? "done" : i === s.next ? "next" : undefined);
        li.append(icon(st.done ? "circle-check" : "circle", 16), el("span", undefined, st.job));
        if (i === s.next) {
          const show = el("button", "lesson-show", "Show me");
          show.type = "button"; show.title = "Show me where: the guide goes to it again";
          show.prepend(icon("eye", 14));
          show.addEventListener("click", () => card.show());
          li.append(show);
        }
        ol.append(li);
      });
      const why = s.next >= 0 ? s.steps[s.next].why : null;
      const foot = s.done
        ? el("p", "lesson-done", s.end ?? o.done ??"Done. This rig is yours now: keep playing, or take another lesson from ?")
        : why ? (() => { const p = el("p", "lesson-why"); p.append(icon("circle-alert", 16), el("span", undefined, why)); return p; })() : null;
      const course = lessonOf(s.id), extra: HTMLElement[] = [];
      if (course && !s.done && s.steps.every((st) => !st.done)) {
        const learn = el("div", "lesson-learn"), ul = el("ul");
        for (const l of course.learn) ul.append(el("li", undefined, l));
        learn.append(el("b", undefined, `Lesson ${LESSONS.indexOf(course) + 1} of ${LESSONS.length}. You will learn:`), ul);
        extra.push(learn);
      }
      if (course && s.done) {
        markLessonDone(course.id);
        const now = el("div", "lesson-learn"), next = nextLesson(course.id);
        now.append(el("b", undefined, "You can now"), el("p", undefined, `${course.canNow[0]!.toUpperCase()}${course.canNow.slice(1)}.`));
        if (next) {
          const a = el("a", "lesson-next");
          a.href = lessonHref(next, roles()); a.append(el("span", undefined, `Next: ${LESSONS.indexOf(next) + 1}. ${next.name}`), icon("chevron-right", 16));
          now.append(a);
        } else now.append(el("p", undefined, "That is the whole course. Well done."));
        extra.push(now);
      }
      box.replaceChildren(head, ...(s.done ? [] : extra), ol, ...(foot ? [foot] : []), ...(s.done ? extra : []));
    },
  };
  card.frame();
  return card;
}
