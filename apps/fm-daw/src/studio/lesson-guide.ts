// The guide to a lesson step's target, one piece for every lesson page. The lesson card (lesson-card.ts) calls it: when
// the next step points somewhere new it goes there, its "Show me" goes there again, and when the step says what is in
// the way (a wrong move) it shows that as a hint. On a page (the five tools' lessons) it scrolls the control into view
// and rings it, with the step's short instruction beside it; the 3D rooms bring their own (room/guide-cam.ts): the
// camera flies to the gear and back. Reduced motion jumps instead of gliding. The ring and hint take no clicks.
import "./lesson-guide.css";
import { icon } from "../amp/icons.ts";
import type { LessonView } from "./page-lesson.ts";
import type { GuideCam, Pose } from "../room/guide-cam.ts";
import type { Vec3 } from "../room/room.ts";

/** What the card asks of a guide. `go`: the next step's target, new (`asked` false) or asked for again with Show me. */
export type Guide = { go(s: LessonView, asked: boolean): void; hint(why: string): void; clear(): void };

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The instruction itself: a step's words up to its colon ("Clean the amp up: its Gain knob to 3 or under"). */
export const shortJob = (job: string) => job.split(": ")[0];

const HINT_MS = 7000;

/** The page guide: the first of the step's selectors on screen is scrolled to and ringed while that step is next. */
export function pageGuide(): Guide {
  const ring = document.createElement("div"), tip = document.createElement("div"), words = document.createElement("span");
  ring.className = "lesson-ring"; tip.className = "lesson-tip";
  ring.hidden = tip.hidden = true;
  ring.setAttribute("aria-hidden", "true");
  tip.setAttribute("role", "status");
  tip.append(icon("circle-alert", 15), words);
  document.body.append(ring, tip);
  let at: readonly string[] = [], on: Element | null = null, tipUntil = 0, raf = 0;

  const find = () => {
    for (const sel of at) {
      for (const e of document.querySelectorAll(sel)) if (shown(e)) return e;
    }
    return null;
  };
  // the ring follows its control as the page scrolls or redraws, and finds it again when the page swaps it out
  const follow = () => {
    raf = 0;
    if (!at.length) return;
    if (!on || !on.isConnected || !shown(on)) on = find();
    const box = on?.getBoundingClientRect();
    if (box) aside(box);
    const r = box && on && !covered(on, box) ? box : null;
    ring.hidden = !r;
    tip.hidden = !r || performance.now() > tipUntil;
    if (r) {
      const pad = 6;
      Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      // the tip under the control, or over it near the window's foot; kept inside the window
      const below = r.bottom + 10 + tip.offsetHeight < innerHeight - 44;
      tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left))}px`;
      tip.style.top = `${below ? r.bottom + 10 : Math.max(8, r.top - 10 - tip.offsetHeight)}px`;
    }
    raf = requestAnimationFrame(follow);
  };
  const say = (text: string, why: boolean) => {
    words.textContent = text;
    tip.classList.toggle("why", why);
    tipUntil = performance.now() + HINT_MS;
  };

  return {
    go(s, asked) {
      at = s.at ?? [];
      on = find();
      const step = s.steps[s.next];
      if (step) say(shortJob(step.job), false);
      if (on) {
        const r = on.getBoundingClientRect();
        if (asked || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) {
          on.scrollIntoView({ block: "center", inline: "center", behavior: reducedMotion() ? "auto" : "smooth" });
        }
        ring.classList.remove("pulse");
        void ring.offsetWidth; // restart the pulse
        ring.classList.add("pulse");
      }
      if (!raf) raf = requestAnimationFrame(follow);
    },
    hint(why) { say(why, true); },
    clear() { at = []; on = null; ring.hidden = tip.hidden = true; document.querySelector(".lesson-aside")?.classList.remove("lesson-aside"); },
  };
}

/** A start screen or a panel over the control: the ring waits until it is in the open. */
function covered(e: Element, r: DOMRect) {
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !top || !(e.contains(top) || top.contains(e));
}

/** The lesson card pinned at the bottom left steps over to the right while it would hide the control (and back). */
function aside(r: DOMRect) {
  const card = document.querySelector("#lesson.lesson-float");
  if (!(card instanceof HTMLElement) || card.hidden) return;
  const c = card.getBoundingClientRect(), right = card.classList.contains("lesson-aside");
  const homeLeft = right ? 12 : c.left;
  card.classList.toggle("lesson-aside", r.right > homeLeft && r.left < homeLeft + c.width && r.bottom > c.top && r.top < c.bottom);
}

function shown(e: Element) {
  if (!e.getClientRects().length) return false;
  const st = getComputedStyle(e);
  return st.visibility !== "hidden" && st.display !== "none";
}

/** The 3D rooms' guide: the camera flies to the gear the step is about (GuideCam), the step's instruction and any hint
 *  go to the room's own line. `target` is that gear in the camera's frame, `eye` your view, `can` false while a
 *  panel covers the room (Show me still goes). */
export function roomGuide(cam: GuideCam, o: { target(): Vec3 | null; eye(): Pose; say(text: string): void; can(): boolean }): Guide {
  const now = () => performance.now() / 1000;
  return {
    go(s, asked) {
      const step = s.steps[s.next], at = o.target();
      if (step) o.say(shortJob(step.job));
      if (at && (asked || o.can())) cam.show(at, o.eye(), now(), reducedMotion());
    },
    hint(why) { o.say(why); },
    clear() { cam.home(now()); },
  };
}
