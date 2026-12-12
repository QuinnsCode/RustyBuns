// Learn's paths board (#7356), on the front door's Learn shelf (front.ts) and the Green Room's Learn tab
// (green-room.ts). On a first visit it asks the short tune-your-view quiz (learn-view.ts QUIZ), one tap per question,
// skippable; then it lists the paths in the order the answers give: the best fit open on top, the other fits folded, the
// rest behind "See everything". "Tune my view again" asks again. A path with no lessons yet is a "coming soon" card.
// Laid out as a book: a shelf of spines on top (one per path still to read), each path a volume whose lessons are
// entries with a drawn plate (learn/plates.ts), a row per group that scrolls sideways. A path whose every lesson is
// finished moves off the shelf into "Finished" at the bottom, with its certificate under it (learn-certificates.ts). Kept in this browser, no account.
import "./learn-board.css";
import { check } from "@rustybuns/util/guard";
import { learnDone } from "./lessons-done.ts";
import { certShelf } from "./learn-certificates.ts";
import { plate } from "./learn/plates.ts";
import { ICON, iconSvg, TOUR_PAGE, type LearnPath } from "./paths.ts";
import { arrange, keepLearnView, LearnView, learnView, QUIZ, SAY, tuned } from "./learn-view.ts";

// lucide (ISC): sliders-horizontal, sparkles, compass
const COMPASS = '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>';
const TUNE = '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>';
const SOON = '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const lessonsOf = (p: LearnPath) => p.groups.flatMap((g) => g.lessons);
/** Every lesson of the path finished here (and it has some). */
const finished = (p: LearnPath, done: readonly string[]) => lessonsOf(p).length > 0 && lessonsOf(p).every((l) => done.includes(l.id));

/** A path's lessons as a book's entries under their groups: a plate, the figure number and minutes, the title and what it
 *  does. A finished one is ticked (lessons-done.ts). */
function lessonList(p: LearnPath): Node {
  const done = learnDone(), box = el("div", "lb-lessons");
  let fig = 0;
  for (const g of p.groups) {
    const ol = el("ol", "lb-run");
    ol.setAttribute("aria-label", g.say);
    for (const l of g.lessons) {
      const ok = done.includes(l.id), li = el("li", ok ? "lb-entry done" : "lb-entry"), a = el("a");
      a.href = l.href; a.dataset.lesson = l.id;
      const pic = el("div", "lb-plate");
      pic.innerHTML = plate(l.id);
      const fn = el("span", "lb-fn"), tick = el("span", "lb-tick");
      tick.innerHTML = iconSvg(ok ? ICON.done : ICON.play, 14);
      tick.append(ok ? "Done" : `${l.minutes} min`);
      fn.append(el("b", undefined, `Fig. ${++fig}`), tick);
      a.append(pic, fn, el("span", "lb-title", l.name), el("span", "lb-does", l.does));
      li.append(a); ol.append(li);
    }
    box.append(el("h4", undefined, g.say), ol);
  }
  return box;
}

/** Mount the board in `box`. `body` draws an open path's lessons (the Green Room's trail); the default is a list. */
export function mountLearnBoard(box: HTMLElement, o: { body?: (p: LearnPath) => Node } = {}) {
  let view = learnView();
  const keep = (next: unknown) => { view = check(LearnView, next) ?? view; keepLearnView(view); draw(); };

  function quiz(): HTMLElement {
    const at = QUIZ.findIndex((q) => view[q.id] === undefined), q = QUIZ[at]!;
    const sec = el("section", "lb-quiz");
    sec.setAttribute("aria-label", "Tune your view");
    const step = el("p", "lb-step");
    step.innerHTML = iconSvg(TUNE, 16);
    step.append(`Tune your view · ${at + 1} of ${QUIZ.length}`);
    const picks = el("div", "lb-picks");
    for (const id of q.picks) {
      const b = el("button", "lb-pick", SAY[id]);
      b.type = "button"; b.dataset.q = q.id; b.dataset.pick = id;
      b.addEventListener("click", () => keep({ ...view, [q.id]: id }));
      picks.append(b);
    }
    const skip = el("button", "lb-skip", "Skip: show me everything");
    skip.type = "button";
    skip.addEventListener("click", () => keep({ ...view, skipped: true }));
    sec.append(step, el("h3", undefined, q.ask), picks, skip);
    return sec;
  }

  function card(p: LearnPath, open: boolean): HTMLElement {
    const minutes = p.groups.reduce((n, g) => n + g.lessons.reduce((m, l) => m + l.minutes, 0), 0);
    const count = p.groups.reduce((n, g) => n + g.lessons.length, 0);
    const head = (into: HTMLElement) => {
      into.append(el("span", "lb-level", p.level === "explore" ? "Explore" : "Path"), el("b", "lb-name", p.name), el("span", "lb-why", p.why));
    };
    if (!count) {
      const c = el("div", "lb-path soon");
      c.dataset.path = p.id;
      head(c);
      const s = el("span", "lb-soon");
      s.innerHTML = iconSvg(SOON, 14); s.append("Coming soon");
      c.append(s);
      return c;
    }
    const d = el("details", "lb-path");
    d.dataset.path = p.id; d.open = open;
    const sum = el("summary");
    head(sum);
    sum.append(el("span", "lb-count", `${count} lesson${count === 1 ? "" : "s"} · about ${Math.round(minutes / 5) * 5} min`));
    d.append(sum, (o.body ?? lessonList)(p));
    return d;
  }

  function paths(): HTMLElement {
    const wrap = el("div", "lb-board"), bar = el("div", "lb-bar"), list = el("div", "lb-paths");
    const all = el("button", "lb-all"), on = !!view.all || !!view.skipped;
    all.type = "button"; all.setAttribute("role", "switch"); all.setAttribute("aria-checked", String(on));
    all.innerHTML = '<span class="lb-knob" aria-hidden="true"></span>'; all.append("See everything");
    // off after a skip there are no answers to narrow it by: ask them
    all.addEventListener("click", () => keep(view.skipped ? { all: false } : { ...view, all: !on }));
    const again = el("button", "lb-tune");
    again.type = "button"; again.innerHTML = iconSvg(TUNE, 16); again.append("Tune my view again");
    again.addEventListener("click", () => keep({ all: view.all }));
    // the Tour: the whole line, electron to stage, as pages to show someone new (src/tour/)
    const tour = el("a", "lb-tour");
    tour.href = TOUR_PAGE; tour.innerHTML = iconSvg(COMPASS, 16); tour.append("Take the Tour");
    bar.append(tour, all, again);
    const done = learnDone(), shown = arrange(view).filter((s) => !s.hidden);
    const reading = shown.filter((s) => !finished(s.path, done)), read = shown.filter((s) => finished(s.path, done));
    for (const s of reading) list.append(card(s.path, s.open));
    wrap.append(bar, shelf(reading.map((s) => s.path), list), list);
    if (read.length) {
      // a path read to the end leaves the shelf: its volume waits here, folded, to read again
      const fin = el("section", "lb-finished"), h = el("h3");
      h.innerHTML = iconSvg(ICON.done, 18); h.append(`Finished · ${read.length}`);
      const shelfDone = el("div", "lb-paths");
      for (const s of read) shelfDone.append(card(s.path, false));
      fin.append(h, shelfDone);
      wrap.append(fin);
    }
    // a path read to the end is a certificate under it; every path, the Knowledge Wizard (#7941)
    const certs = certShelf(done);
    if (certs) wrap.append(certs);
    return wrap;
  }

  /** The shelf: a spine per path still to read, its height its length; a press opens that volume and goes to it. */
  function shelf(ps: readonly LearnPath[], list: HTMLElement): HTMLElement {
    const nav = el("nav", "lb-shelf"), done = learnDone();
    nav.setAttribute("aria-label", "Paths");
    for (const p of ps) {
      const n = lessonsOf(p).length;
      if (!n) continue;
      const b = el("button", "lb-spine");
      b.type = "button"; b.dataset.spine = p.id; b.dataset.level = p.level;
      b.style.height = `${230 + n * 3}px`;
      const left = n - lessonsOf(p).filter((l) => done.includes(l.id)).length;
      b.append(el("span", "lb-spine-name", p.name), el("span", "lb-spine-n", left === n ? String(n) : `${left} left`));
      b.title = `${p.name}: ${n} lessons`;
      b.addEventListener("click", () => {
        const d = list.querySelector<HTMLDetailsElement>(`details.lb-path[data-path="${p.id}"]`);
        if (!d) return;
        d.open = true;
        d.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
      nav.append(b);
    }
    return nav;
  }

  function draw() { box.replaceChildren(tuned(view) ? paths() : quiz()); }
  draw();
  return { redraw: draw };
}
