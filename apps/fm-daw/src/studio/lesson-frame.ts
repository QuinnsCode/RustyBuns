// Lesson mode, plain to see: while a lesson is on, a frame in the Learn lane's teal runs round the whole view and a
// small tab on it says which lesson, which step, and offers Leave. Done or left, both go and it is the open studio
// again. Every lesson page has it through its lesson card (lesson-card.ts mountLessonCard): the gear room, the jam
// room's lessons and the tools' own (?lesson=beat, mix, amp, build, plan). In the rooms' Learning mode (learning-mode.ts)
// it stays up between lessons too, and the tab says how many are done. Neither takes a click but the tab's buttons.
import "./lesson-frame.css";
import { icon } from "../amp/icons.ts";
import type { LessonView } from "./page-lesson.ts";

/** Learning mode as the tab says it: how far along, its way out, and what brings the list of lessons back (null: it is out). */
export interface Learning { say: string; leave(): void; list: (() => void) | null }

export function mountLessonFrame(leaveLesson: () => void) {
  const frame = document.createElement("div");
  frame.className = "lesson-frame";
  frame.hidden = true;
  frame.setAttribute("aria-hidden", "true");
  const tab = document.createElement("div");
  tab.className = "lesson-tab";
  tab.hidden = true;
  tab.setAttribute("role", "status");
  const words = document.createElement("span"), step = document.createElement("span"), out = document.createElement("button"), list = document.createElement("button");
  let leave = leaveLesson, open = () => {};
  words.className = "lesson-tab-name"; step.className = "lesson-tab-step";
  out.type = "button"; out.className = "lesson-tab-leave"; out.textContent = "Leave";
  out.addEventListener("click", () => leave());
  list.type = "button"; list.className = "lesson-tab-leave lesson-tab-list"; list.textContent = "Lessons"; list.title = "Show the lessons again";
  list.addEventListener("click", () => open());
  tab.append(icon("graduation-cap", 16), words, step, list, out);
  document.body.append(frame, tab);
  return {
    /** The lesson as it stands: framed while it runs; with none on, or once it is done, gone, unless Learning mode is on. */
    show(s: LessonView | null, learning: Learning | null = null) {
      const lesson = s && !s.done ? s : null, on = !!lesson || !!learning;
      frame.hidden = tab.hidden = !on;
      // a page that scrolls keeps its foot clear of the tab (lesson-frame.css)
      document.documentElement.classList.toggle("lesson-on", on);
      list.hidden = !!lesson || !learning?.list;
      open = learning?.list ?? open;
      leave = lesson || !learning ? leaveLesson : learning.leave;
      out.title = lesson ? "Leave the lesson: what you made stays" : "Leave Learning mode";
      if (lesson) {
        words.textContent = `Lesson: ${lesson.title}`;
        step.textContent = lesson.next >= 0 ? `Step ${lesson.next + 1} of ${lesson.steps.length}` : "";
      } else if (learning) { words.textContent = "Learning"; step.textContent = learning.say; }
    },
    /** Whether the frame is up (for probes). */
    on: () => !frame.hidden,
  };
}
