// Learn's paths board (#7356), on the front door's Learn shelf (front.ts) and the Green Room's Learn tab
// (green-room.ts). On a first visit it asks the short tune-your-view quiz (learn-view.ts QUIZ), one tap per question,
// skippable; then it lists the paths in the order the answers give: the best fit on top, then the other fits, the
// rest behind "See everything". "Tune my view again" asks again. A path with no lessons yet is a "coming soon" card.
// Two pages (#7940): page 1 is the shelf and the cards; a card or a spine goes to page 2, that path alone (its lessons and
// one Start / Carry on), with ?path=<id> in the URL so the browser's Back comes back to page 1. Under the
// cards, the map of where each path sits (learn-map.ts) and the certificates (learn-certs.ts); a dot goes to page 2 too.
// Laid out as a book: a shelf of spines on top (one per path still to read), each path a volume: a row per lesson, and
// a panel beside them with the next lesson's drawn plate (learn/plates.ts), Start and the certificate. A path whose every lesson is
// finished moves off the shelf into "Finished" at the bottom. Kept in this browser, no account.
import "./learn-board.css";
import { check } from "@rustybuns/util/guard";
import { learnDone } from "./lessons-done.ts";
import { plate } from "./learn/plates.ts";
import { certShelf, certTile } from "./learn-certs.ts";
import { pathMap } from "./learn-map.ts";
import { lessonHref, lessonOpen, LOCK, lockSay, roles } from "./lesson-lock.ts";
import { ICON, iconSvg, LEARN_PATHS, learnPathOf, TOUR_PAGE, type LearnPath, type Lesson, type Subject } from "./paths.ts";
import { arrange, keepLearnView, LearnView, learnView, QUIZ, SAY, tuned } from "./learn-view.ts";

// lucide (ISC): sliders-horizontal, sparkles, compass
const COMPASS = '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>';
const TUNE = '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>';
const BACK = '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>';
// lucide (ISC): plug, zap, atom, cpu, sliders-vertical: the emblem stamped on a subject's covers
const EMBLEM: Record<Subject, string> = {
  setup: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  ee: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  physics: '<circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/>',
  boards: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
  mix: '<path d="M10 8h4"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M17 16h4"/><path d="M19 12V3"/><path d="M19 21v-5"/><path d="M3 14h4"/><path d="M5 10V3"/><path d="M5 21v-7"/>',
};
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

/** A path's lessons, one row each, under their groups when there are several: its number, what it's called, what it does
 *  and its minutes. A finished one is ticked (lessons-done.ts), `next` is the one to read now. The rows share the
 *  window's height (--rows, the CSS), so a whole path is on screen at once on a desktop. */
function lessonList(p: LearnPath, done: readonly string[], next: Lesson | undefined): Node {
  const titled = p.groups.length > 1, rows = lessonsOf(p).length + (titled ? p.groups.length : 0), box = el("div", rows > 18 ? "lb-lessons long" : "lb-lessons");
  box.style.setProperty("--rows", String(rows));
  let n = 0;
  for (const g of p.groups) {
    const ol = el("ol");
    ol.setAttribute("aria-label", g.say);
    for (const l of g.lessons) {
      const ok = done.includes(l.id), open = lessonOpen(l.id, roles()), li = el("li"), a = el("a", ok ? "lb-row done" : l === next ? "lb-row next" : "lb-row");
      a.classList.toggle("locked", !open);
      a.href = lessonHref(l, roles()); a.dataset.lesson = l.id; a.title = l.does;
      const no = el("span", "lb-no", String(++n));
      if (ok) { no.innerHTML = iconSvg(ICON.done, 22); no.setAttribute("aria-label", "Done"); }
      const min = el("span", "lb-min", open ? `${l.minutes} min` : "Locked");
      if (!open) min.insertAdjacentHTML("afterbegin", iconSvg(LOCK, 14));
      a.append(no, el("span", "lb-title", l.name), el("span", "lb-does", l.does), min);
      li.append(a); ol.append(li);
    }
    if (titled) box.append(el("h4", undefined, g.say));
    box.append(ol);
  }
  return box;
}

/** Mount the board in `box`. `who` is the name on a certificate (learn-certs.ts). */
export function mountLearnBoard(box: HTMLElement, o: { who?: () => string | null } = {}) {
  let view = learnView();
  const who = o.who ?? (() => null);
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

  // ---- the two pages: ?path=<id> in the URL is page 2 for that path; Back pops it ----
  const hrefOf = (id: string | null) => {
    const q = new URLSearchParams(location.search);
    if (id) q.set("path", id); else q.delete("path");
    const qs = q.toString();
    return `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`;
  };
  const opened = () => {
    const p = learnPathOf(new URLSearchParams(location.search).get("path") ?? "");
    return p && lessonsOf(p).length ? p : null;
  };
  const go = (id: string | null) => {
    history.pushState(history.state, "", hrefOf(id));
    draw();
    // the page swapped under the reader: bring its top into view, and keyboard focus with it
    if (box.getBoundingClientRect().top < 80) box.scrollIntoView({ block: "start" });
    box.querySelector<HTMLElement>(id ? ".lb-volume h3" : `.lb-path[data-path]`)?.focus({ preventScroll: true });
  };
  // a plain click goes in place; a middle or Cmd click opens the link as a new tab
  const inPlace = (a: HTMLAnchorElement, id: string | null) => a.addEventListener("click", (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); go(id);
  });
  addEventListener("popstate", () => draw());

  /** A path's size in two parts, "13 lessons" and "about 145 min": one line on its page, two at a cover's foot. */
  const sizeParts = (p: LearnPath) => {
    const count = lessonsOf(p).length, minutes = lessonsOf(p).reduce((m, l) => m + l.minutes, 0);
    return [`${count} lesson${count === 1 ? "" : "s"}`, `about ${Math.round(minutes / 5) * 5} min`] as const;
  };
  const sizeOf = (p: LearnPath) => sizeParts(p).join(" · ");
  const head = (p: LearnPath, into: HTMLElement, name: HTMLElement = el("b", "lb-name", p.name)) => {
    into.append(el("span", "lb-level", p.level === "explore" ? "Explore" : "Path"), name, el("span", "lb-why", p.why));
  };

  /** A card as a bound book's front cover: cloth by level and subject, the subject's emblem stamped in foil, the house's
   *  imprint at the foot (the CSS lays the parts out). */
  const cover = (p: LearnPath, c: HTMLElement, foot: HTMLElement) => {
    c.dataset.path = p.id; c.dataset.level = p.level; c.dataset.subject = p.subject;
    const mark = el("span", "lb-emblem");
    mark.setAttribute("aria-hidden", "true");
    mark.innerHTML = iconSvg(EMBLEM[p.subject], 22);
    head(p, c);
    c.append(mark, foot, el("span", "lb-imprint", "Qollab Studio"));
    return c;
  };

  /** Page 1's card: the path's name, why and size, as a book cover; a press goes to its page. */
  function card(p: LearnPath): HTMLElement {
    if (!lessonsOf(p).length) {
      const s = el("span", "lb-soon");
      s.innerHTML = iconSvg(SOON, 14); s.append("Coming soon");
      return cover(p, el("div", "lb-path soon"), s);
    }
    const a = el("a", "lb-path");
    a.href = hrefOf(p.id);
    inPlace(a, p.id);
    const foot = el("span", "lb-count");
    for (const s of sizeParts(p)) foot.append(el("span", undefined, s));
    return cover(p, a, foot);
  }

  /** Page 2: one path. Its lessons, a row each, and beside them the same panel for every path: its name and size, one
   *  button that opens the next lesson to read (its plate over it), and the certificate. */
  function volume(p: LearnPath): HTMLElement {
    const done = learnDone(), ls = lessonsOf(p), next = ls.find((l) => !done.includes(l.id)), to = next ?? ls[0]!, open = lessonOpen(to.id, roles()), say = lockSay(roles());
    const sec = el("section", "lb-volume");
    sec.dataset.path = p.id;
    const back = el("a", "lb-back");
    back.href = hrefOf(null); back.innerHTML = iconSvg(BACK, 16); back.append("All paths");
    inPlace(back, null);
    const side = el("header", "lb-side"), name = el("h3", "lb-name", p.name);
    name.tabIndex = -1;
    head(p, side, name);
    const pic = el("div", "lb-plate"), start = el("a", "lb-start");
    pic.innerHTML = plate(to.id);
    start.href = lessonHref(to, roles()); start.dataset.lesson = to.id;
    start.innerHTML = iconSvg(open ? ICON.play : LOCK, 18);
    start.append(!open ? "Locked" : !next ? "Read it again" : next === ls[0] ? "Start" : "Carry on", el("span", "lb-start-what", to.name));
    // the certificate: earned, or how far along (learn-certs.ts)
    side.append(el("span", "lb-count", sizeOf(p)), pic, start, ...(say ? [el("p", "lb-locked-say", say)] : []), certTile({ kind: "path", path: p }, done, who));
    sec.append(back, side, lessonList(p, done, next));
    return sec;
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
    tour.href = TOUR_PAGE; tour.innerHTML = iconSvg(COMPASS, 16); tour.append("Take the Tour of Courses!");
    bar.append(tour, all, again);
    const done = learnDone(), shown = arrange(view).filter((s) => !s.hidden);
    const reading = shown.filter((s) => !finished(s.path, done)), read = shown.filter((s) => finished(s.path, done));
    for (const s of reading) list.append(card(s.path));
    // under the cards: where each path sits (learn-map.ts), then the certificates (learn-certs.ts)
    const withLessons = LEARN_PATHS.filter((p) => lessonsOf(p).length);
    wrap.append(bar, shelf(reading.map((s) => s.path)), list, pathMap(withLessons, (p) => finished(p, done), (p) => go(p.id)), certShelf(withLessons, done, who));
    if (read.length) {
      // a path read to the end leaves the shelf: its volume waits here, folded, to read again
      const fin = el("section", "lb-finished"), h = el("h3");
      h.innerHTML = iconSvg(ICON.done, 18); h.append(`Finished · ${read.length}`);
      const shelfDone = el("div", "lb-paths");
      for (const s of read) shelfDone.append(card(s.path));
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
      b.type = "button"; b.dataset.spine = p.id; b.dataset.level = p.level; b.dataset.subject = p.subject;
      b.style.height = `${230 + n * 3}px`;
      const left = n - lessonsOf(p).filter((l) => done.includes(l.id)).length;
      b.append(el("span", "lb-spine-name", p.name), el("span", "lb-spine-n", left === n ? String(n) : `${left} left`));
      b.title = `${p.name}: ${n} lessons`;
      b.addEventListener("click", () => go(p.id));
      nav.append(b);
    }
    return nav;
  }

  function draw() { const p = opened(); box.replaceChildren(p ? volume(p) : tuned(view) ? paths() : quiz()); }
  draw();
  return { redraw: draw };
}
