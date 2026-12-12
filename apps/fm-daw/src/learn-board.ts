// Learn's paths board (#7356), on the front door's Learn shelf (front.ts) and the Green Room's Learn tab
// (green-room.ts). On a first visit it asks the short tune-your-view quiz (learn-view.ts QUIZ), one tap per question,
// skippable; then it lists the paths in the order the answers give: the best fit first, the rest behind "See
// everything". "Tune my view again" asks again. A path with no lessons yet is a "coming soon" card.
// Two pages (owner, 2026-12-11: a card that opened in place pushed the others away). Page 1: a shelf of spines (one per
// path still to read), the path cards, the map of where each path sits (learn-map.ts) and the certificates
// (learn-certs.ts). A press on a card, a spine or a dot is page 2 for that path: its lessons as a book's entries with a
// drawn plate (learn/plates.ts), and one button that starts it or carries on. The path is `?path=` in the URL, so Back
// is page 1 again and a link can open page 2. A path whose every lesson is finished moves off the shelf into "Finished".
// Kept in this browser, no account.
import "./learn-board.css";
import { check } from "@rustybuns/util/guard";
import { learnDone } from "./lessons-done.ts";
import { plate } from "./learn/plates.ts";
import { certShelf, certTile } from "./learn-certs.ts";
import { pathMap } from "./learn-map.ts";
import { ICON, iconSvg, LEARN_PATHS, learnPathOf, TOUR_PAGE, type LearnPath } from "./paths.ts";
import { arrange, keepLearnView, LearnView, learnView, QUIZ, SAY, tuned } from "./learn-view.ts";

// lucide (ISC): sliders-horizontal, sparkles, compass, arrow-left
const COMPASS = '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>';
const TUNE = '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>';
const SOON = '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>';
const BACK = '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>';
/** The URL's key for the open path (page 2). */
export const PATH_PARAM = "path";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const lessonsOf = (p: LearnPath) => p.groups.flatMap((g) => g.lessons);
/** Every lesson of the path finished here (and it has some). */
const finished = (p: LearnPath, done: readonly string[]) => lessonsOf(p).length > 0 && lessonsOf(p).every((l) => done.includes(l.id));
const withLessons = LEARN_PATHS.filter((p) => lessonsOf(p).length);
const minutesOf = (p: LearnPath) => lessonsOf(p).reduce((m, l) => m + l.minutes, 0);
/** The path the URL opens (page 2), if it has lessons. */
const pathInUrl = () => {
  const p = learnPathOf(new URLSearchParams(location.search).get(PATH_PARAM) ?? "");
  return p && lessonsOf(p).length ? p : null;
};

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

/** Mount the board in `box`. `body` draws a path's lessons on its page (the Green Room's trail); the default is the book's
 *  entries. `who` is the name on a certificate. */
export function mountLearnBoard(box: HTMLElement, o: { body?: (p: LearnPath) => Node; who?: () => string | null } = {}) {
  let view = learnView(), at = pathInUrl();
  const who = o.who ?? (() => null);
  const keep = (next: unknown) => { view = check(LearnView, next) ?? view; keepLearnView(view); draw(); };
  /** Page 2 for `p`, or page 1 with null: a new history entry, so Back undoes it. */
  const go = (p: LearnPath | null) => {
    at = p;
    const u = new URL(location.href);
    if (p) u.searchParams.set(PATH_PARAM, p.id); else u.searchParams.delete(PATH_PARAM);
    history.pushState(null, "", u);
    draw();
    if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  addEventListener("popstate", () => { const p = pathInUrl(); if (box.isConnected && p !== at) { at = p; draw(); } });

  function quiz(): HTMLElement {
    const step0 = QUIZ.findIndex((q) => view[q.id] === undefined), q = QUIZ[step0]!;
    const sec = el("section", "lb-quiz");
    sec.setAttribute("aria-label", "Tune your view");
    const step = el("p", "lb-step");
    step.innerHTML = iconSvg(TUNE, 16);
    step.append(`Tune your view · ${step0 + 1} of ${QUIZ.length}`);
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

  const head = (into: HTMLElement, p: LearnPath) =>
    into.append(el("span", "lb-level", p.level === "explore" ? "Explore" : "Path"), el("b", "lb-name", p.name), el("span", "lb-why", p.why));

  /** A path's card on page 1: a press goes to its page. */
  function card(p: LearnPath, best: boolean): HTMLElement {
    const count = lessonsOf(p).length;
    if (!count) {
      const c = el("div", "lb-path soon");
      c.dataset.path = p.id;
      head(c, p);
      const s = el("span", "lb-soon");
      s.innerHTML = iconSvg(SOON, 14); s.append("Coming soon");
      c.append(s);
      return c;
    }
    const b = el("button", "lb-path");
    b.type = "button"; b.dataset.path = p.id;
    if (best) b.append(el("span", "lb-best", "Your best fit"));
    head(b, p);
    const left = count - lessonsOf(p).filter((l) => learnDone().includes(l.id)).length;
    const foot = el("span", "lb-count", `${count} lesson${count === 1 ? "" : "s"} · about ${Math.round(minutesOf(p) / 5) * 5} min${left < count ? ` · ${left ? `${left} left` : "all done"}` : ""}`);
    const go_ = el("span", "lb-go");
    go_.innerHTML = iconSvg(ICON.arrow, 18);
    foot.append(go_);
    b.append(foot);
    b.addEventListener("click", () => go(p));
    return b;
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
    for (const s of reading) list.append(card(s.path, s.open && !view.skipped));
    wrap.append(bar, shelf(reading.map((s) => s.path)), list, pathMap(withLessons, (p) => finished(p, done), go), certShelf(withLessons, done, who));
    if (read.length) {
      // a path read to the end leaves the shelf: its card waits here, to read again
      const fin = el("section", "lb-finished"), h = el("h3");
      h.innerHTML = iconSvg(ICON.done, 18); h.append(`Finished · ${read.length}`);
      const shelfDone = el("div", "lb-paths");
      for (const s of read) shelfDone.append(card(s.path, false));
      fin.append(h, shelfDone);
      wrap.append(fin);
    }
    return wrap;
  }

  /** The shelf: a spine per path still to read, its height its length; a press goes to that path's page. */
  function shelf(ps: readonly LearnPath[]): HTMLElement {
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
      b.addEventListener("click", () => go(p));
      nav.append(b);
    }
    return nav;
  }

  /** Page 2: one path, its progress, the button that starts it or carries on, its certificate and its lessons. */
  function course(p: LearnPath): HTMLElement {
    const done = learnDone(), ls = lessonsOf(p), n = ls.filter((l) => done.includes(l.id)).length;
    const sec = el("section", "lb-course");
    sec.dataset.path = p.id;
    sec.setAttribute("aria-label", p.name);
    const back = el("button", "lb-back");
    back.type = "button"; back.innerHTML = iconSvg(BACK, 16); back.append("All paths");
    back.addEventListener("click", () => go(null));
    const top = el("header", "lb-course-head");
    head(top, p);
    top.append(el("span", "lb-count", `${ls.length} lessons · about ${Math.round(minutesOf(p) / 5) * 5} min · ${n} of ${ls.length} done`));
    const bar = el("div", "lb-progress");
    bar.innerHTML = `<i style="width:${Math.round((n / ls.length) * 100)}%"></i>`;
    const next = ls.find((l) => !done.includes(l.id)) ?? ls[0]!;
    const start = el("a", "lb-start");
    start.href = next.href; start.dataset.start = next.id;
    start.innerHTML = iconSvg(ICON.play, 16);
    start.append(`${n === 0 ? "Start" : n === ls.length ? "Read it again" : "Carry on"}: ${next.name}`);
    const side = el("div", "lb-course-side");
    side.append(start, certTile({ kind: "path", path: p }, done, who));
    const intro = el("div", "lb-course-top");
    intro.append(top, side);
    sec.append(back, intro, bar, (o.body ?? lessonList)(p));
    return sec;
  }

  function draw() { box.replaceChildren(at ? course(at) : tuned(view) ? paths() : quiz()); }
  draw();
  return { redraw: draw };
}
