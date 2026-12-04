// Lesson mode, plain to see: while a lesson is on, a frame in the Learn lane's teal runs round the whole view and a
// small tab on it says which lesson, which step, and offers Leave. Done or left, both go and it is the open studio
// again. Every lesson page has it through its lesson card (lesson-card.ts mountLessonCard): the gear room, the jam
// room's lessons and the tools' own (?lesson=beat, mix, amp, build, plan). Neither takes a click but the tab's button.
import "./lesson-frame.css";
import { icon } from "../amp/icons.ts";
import type { LessonView } from "./page-lesson.ts";

export function mountLessonFrame(leave: () => void) {
  const frame = document.createElement("div");
  frame.className = "lesson-frame";
  frame.hidden = true;
  frame.setAttribute("aria-hidden", "true");
  const tab = document.createElement("div");
  tab.className = "lesson-tab";
  tab.hidden = true;
  tab.setAttribute("role", "status");
  const words = document.createElement("span"), step = document.createElement("span"), out = document.createElement("button");
  words.className = "lesson-tab-name"; step.className = "lesson-tab-step";
  out.type = "button"; out.className = "lesson-tab-leave"; out.textContent = "Leave";
  out.title = "Leave the lesson: what you made stays";
  out.addEventListener("click", leave);
  tab.append(icon("graduation-cap", 16), words, step, out);
  document.body.append(frame, tab);
  return {
    /** The lesson as it stands: framed while it runs, gone with none on or once it is done. */
    show(s: LessonView | null) {
      const on = !!s && !s.done;
      frame.hidden = tab.hidden = !on;
      // a page that scrolls keeps its foot clear of the tab (lesson-frame.css)
      document.documentElement.classList.toggle("lesson-on", on);
      if (!s || !on) return;
      words.textContent = `Lesson: ${s.title}`;
      step.textContent = s.next >= 0 ? `Step ${s.next + 1} of ${s.steps.length}` : "";
    },
    /** Whether the frame is up (for probes). */
    on: () => !frame.hidden,
  };
}
