// A concept lesson's page (/learn.html?lesson=<id>, #7381): any ConceptLesson (concept.ts), drawn in one order: the
// wonder, the steps in plain words, the maths, a worked example, the problem set (answers folded), the check on a real
// tool, then "Why does that happen?" and "Where is it in our gear?". Finishing marks it done (lessons-done.ts), so the
// Learn board ticks it. Each figure loads when it comes on screen and is freed when it goes off. window.qlearn drives it.
import "../brand.css";
import "./page.css";
import { addCommands } from "@rustybuns/util/commands";
import { check, oneOf } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { learnDone, markLessonDone, onLessonsDone } from "../lessons-done.ts";
import { lessonsOnAccount } from "../lessons-keep.ts";
import { signIn } from "../sign-in.ts";
import { DOOR, ICON, iconSvg, learnPathOf, LESSONS, type Lesson } from "../paths.ts";
import { askForLessons } from "../ask-lessons.ts";
import { lessonDoor, roles, taste, tasteSteps, whoHere } from "../lesson-lock.ts";
import { conceptHref, type ConceptLesson, type ConceptPath, type LessonHead } from "./concept.ts";
import type { ExploreLesson } from "./explore.ts";
import { CONCEPT_HEADS, EXPLORE_HEADS } from "./heads.ts";
import { figureHosts, still } from "./figure-host.ts";

// lucide (ISC): arrow-down-to-dot, wrench, sparkles, book-open, arrow-left, external-link, circle-help, rotate-ccw
const DOWN = '<path d="M12 2v14"/><path d="m19 9-7 7-7-7"/><circle cx="12" cy="21" r="1"/>';
const WRENCH = '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>';
const SOON = '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>';
const BOOK = '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>';
const BACK = '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>';
const OUT = '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>';
const WHY = '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>';
const AGAIN = '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const icon = (svg: string, size = 18) => { const s = el("span", "lc-icon"); s.innerHTML = iconSvg(svg, size); return s; };
const section = (id: string, title: string) => {
  const s = el("section", `lc-${id}`);
  s.dataset.part = id;
  s.append(el("h2", undefined, title));
  return s;
};
const formula = (f: { mathml: string }) => { const d = el("div", "lc-formula"); d.innerHTML = f.mathml; return d; };
/** A concept lesson's head, for a link to it: its title, not its body. */
const headOf = (id: string) => CONCEPT_HEADS.find((h) => h.id === id) ?? null;

// ---- figures: loaded when on screen, freed when off (figure-host.ts) ----
const { figure, live } = figureHosts();

// ---- a look inside (lesson-lock.ts): the first half of the steps, the next one fading, then the card that asks ----
/** The steps a look shows: the first half, and the one after them, fading. */
const lookAt = <T>(steps: readonly T[]) => steps.slice(0, tasteSteps(steps.length) + 1);
function lookEnds(ol: HTMLElement, l: { id: string; path: string }, main: HTMLElement): HTMLElement {
  if (ol.childElementCount > 1) { const last = ol.lastElementChild!; last.classList.add("lc-fades"); last.setAttribute("inert", ""); }
  main.append(askForLessons(l.id, l.path.startsWith("explore-") ? "kids" : l.path, true));
  return main;
}

// ---- the lesson ----
function draw(l: ConceptLesson, look: boolean): HTMLElement {
  const main = el("main", "lc");
  main.dataset.lesson = l.id;
  const head = header(l.path, l.minutes, l.title);

  const wonder = el("section", "lc-wonder");
  wonder.dataset.part = "wonder";
  wonder.append(figure(l.wonder.figure, "lc-big"), el("p", "lc-wonder-say", l.wonder.say));

  const steps = section("steps", "In plain words"), ol = el("ol");
  for (const s of look ? lookAt(l.steps) : l.steps) {
    const li = el("li");
    li.append(el("p", undefined, s.say));
    if (s.term) li.append(termOf(s.term));
    if (s.figure) li.append(figure(s.figure, "lc-step-figure"));
    ol.append(li);
  }
  steps.append(ol);
  if (look) { main.append(head, wonder, steps); return lookEnds(ol, l, main); }

  const maths = section("maths", "The maths");
  for (const m of l.maths) maths.append(el("p", undefined, m.say), formula(m.formula));

  const worked = section("worked", "Worked example"), wol = el("ol");
  for (const s of l.worked.steps) { const li = el("li"); li.append(el("p", undefined, s.say)); if (s.formula) li.append(formula(s.formula)); wol.append(li); }
  const ans = el("p", "lc-answer"); ans.append(el("b", undefined, "Answer: "), l.worked.answer);
  worked.append(el("p", "lc-ask", l.worked.ask), wol, ans);

  const problems = section("problems", "Try these");
  l.problems.forEach((p, i) => {
    const box = el("div", "lc-problem");
    const d = el("details"), sum = el("summary", undefined, "Show the answer");
    d.append(sum, el("p", undefined, p.answer));
    box.append(el("p", "lc-ask", `${i + 1}. ${p.ask}`), d);
    problems.append(box);
  });

  const checkS = section("check", "Check it on our gear"), go = el("a", "lc-go");
  go.href = l.check.href; go.append(icon(WRENCH), "Open it");
  checkS.append(el("p", undefined, l.check.say), go);
  if (l.check.then) {
    const then = el("a", "lc-go"); then.href = l.check.then.href; then.dataset.then = ""; then.append(icon(WRENCH), "Open it");
    checkS.append(el("p", undefined, l.check.then.say), then);
  }

  const close = el("section", "lc-close");
  close.dataset.part = "close";
  const why = el("div", "lc-card lc-why");
  why.append(el("h3", undefined, "Why does that happen?"), el("p", undefined, l.why.say));
  const below = l.why.lesson === null ? null : headOf(l.why.lesson);
  if (l.why.lesson === null) { const p = el("p", "lc-end"); p.append(icon(DOWN, 16), "The bottom of the line"); why.append(p); }
  else if (below) { const a = el("a", "lc-link"); a.href = conceptHref(below.id); a.dataset.why = below.id; a.append(icon(WHY, 16), below.title); why.append(a); }
  else { const p = el("p", "lc-soon"); p.dataset.why = l.why.lesson; p.append(icon(SOON, 14), "The lesson one stop down is coming soon"); why.append(p); }
  const gear = el("div", "lc-card lc-gear"), ga = el("a", "lc-link");
  ga.href = l.gear.href; ga.append(icon(WRENCH, 16), "Go to it");
  gear.append(el("h3", undefined, "Where is it in our gear?"), el("p", undefined, l.gear.say), ga);
  close.append(why, gear);

  const more = section("more", "Read more");
  const ul = el("ul");
  for (const r of l.readMore) { const li = el("li"), a = el("a", undefined, r.name); a.href = r.href; a.target = "_blank"; a.rel = "noopener"; a.append(icon(OUT, 14)); li.append(a); ul.append(li); }
  more.append(ul);

  main.append(head, wonder, steps, maths, worked, problems, checkS, close, more, finishRow(l.id));
  return main;
}

/** The last row: "I finished this lesson", which marks it done and turns into "Lesson done". */
function finishRow(id: string): HTMLElement {
  const end = el("footer", "lc-finish");
  const finish = () => {
    markLessonDone(id);
    end.replaceChildren();
    const p = el("p", "lc-done"); p.innerHTML = iconSvg(ICON.done, 20); p.append("Lesson done");
    const a = el("a", "lc-go"); a.href = DOOR; a.append(icon(BACK), "Back to Learn");
    end.append(p, a);
  };
  // finished on another computer, it says so once the account answers
  onLessonsDone(() => { if (end.querySelector("[data-finish]") && learnDone().includes(id)) finish(); });
  if (learnDone().includes(id)) finish();
  else { const b = el("button", "lc-go"); b.type = "button"; b.dataset.finish = ""; b.append(icon(ICON.done), "I finished this lesson"); b.addEventListener("click", finish); end.append(b); }
  return end;
}

/** The lesson's head: the way back, its path and minutes, its title. */
function header(path: string, minutes: number, title: string): HTMLElement {
  const head = el("header", "lc-head"), back = el("a", "lc-back");
  // back to the path's own page on the Learn board (learn-board.ts `?path=`)
  back.href = learnPathOf(path) ? `${DOOR}?path=${encodeURIComponent(path)}#learn` : DOOR; back.append(icon(BACK, 16), "Learn");
  head.append(back, el("p", "lc-kicker", `${learnPathOf(path)?.name ?? "Learn"} · about ${minutes} min`), el("h1", undefined, title));
  return head;
}

/** A new word, explained the first time. */
function termOf(term: { word: string; means: string }): HTMLElement {
  const t = el("p", "lc-term"), d = el("dfn", undefined, term.word);
  t.append(icon(BOOK, 16), d, `: ${term.means}`);
  return t;
}

// ---- an Explore lesson (explore.ts): the toy, short steps each with a picture, Try it, and its real version ----
function drawExplore(l: ExploreLesson, look: boolean): HTMLElement {
  const main = el("main", "lc lc-explore");
  main.dataset.lesson = l.id;
  main.dataset.level = "explore";

  const toy = el("section", "lc-wonder");
  toy.dataset.part = "toy";
  toy.append(figure(l.toy.figure, "lc-big"), el("p", "lc-wonder-say", l.toy.say));

  const steps = section("steps", "Step by step"), ol = el("ol");
  for (const s of look ? lookAt(l.steps) : l.steps) {
    const li = el("li");
    li.append(el("p", undefined, s.say));
    if (s.term) li.append(termOf(s.term));
    // a real lesson's figure comes in plain (no readout, so no formula); the toys' readouts are in short words
    li.append(figure(s.figure, "lc-step-figure", s.figure.startsWith("toy-") ? s.set : { ...s.set, plain: "1" }));
    ol.append(li);
  }
  steps.append(ol);
  if (look) { main.append(header(l.path, l.minutes, l.title), toy, steps); return lookEnds(ol, l, main); }

  const tryS = section("try", "Try it"), go = el("a", "lc-go");
  go.href = l.tryIt.href; go.append(icon(WRENCH), "Open it");
  tryS.append(el("p", undefined, l.tryIt.say), go);

  const close = el("section", "lc-close");
  close.dataset.part = "real";
  const real = el("div", "lc-card lc-real"), twin = headOf(l.real.lesson);
  real.append(el("h3", undefined, "Want the real version?"), el("p", undefined, l.real.say));
  if (twin) { const a = el("a", "lc-link"); a.href = conceptHref(twin.id); a.dataset.real = twin.id; a.append(icon(DOWN, 16), twin.title); real.append(a); }
  else { const p = el("p", "lc-soon"); p.dataset.real = l.real.lesson; p.append(icon(SOON, 14), "The real version is coming soon"); real.append(p); }
  close.append(real);

  main.append(header(l.path, l.minutes, l.title), toy, steps, tryS, close, finishRow(l.id));
  return main;
}

function missing(): HTMLElement {
  const main = el("main", "lc lc-missing"), a = el("a", "lc-go");
  a.href = DOOR; a.append(icon(BACK), "Back to Learn");
  main.append(el("h1", undefined, "No lesson here"), el("p", undefined, "This address names no lesson. Pick one on the Learn board."), a);
  return main;
}

type Head = LessonHead<ConceptPath, unknown>;
/** The coming lesson itself, drawn from its head at once (#7451): the way back, its path, minutes and title, the stage
 *  its picture will fill and its opening line. Its body replaces it when it lands; no spinner. */
function frame(h: Head): HTMLElement {
  const main = el("main", h.path.startsWith("explore-") ? "lc lc-explore" : "lc");
  main.dataset.lesson = h.id;
  main.dataset.loading = "";
  const stage = el("section", "lc-wonder");
  stage.append(el("div", "lc-big"), el("p", "lc-wonder-say", h.does));
  main.append(header(h.path, h.minutes, h.title), stage);
  return main;
}

/** The body didn't arrive (the connection dropped, or a deploy landed between the page and its lesson): say so, and
 *  offer to try again (a fresh load) or go back to Learn. */
function failed(h: Head): HTMLElement {
  const main = el("main", "lc lc-failed"), row = el("div", "lc-failed-row"), again = el("button", "lc-go"), back = el("a", "lc-go");
  main.dataset.lesson = h.id;
  again.type = "button"; again.dataset.retry = ""; again.append(icon(AGAIN), "Try again");
  again.addEventListener("click", () => location.reload());
  back.href = DOOR; back.append(icon(BACK), "Back to Learn");
  row.append(again, back);
  main.append(header(h.path, h.minutes, h.title), el("p", "lc-failed-say", "This lesson didn't load. Try again."), row);
  return main;
}

/** A lesson that isn't open to whoever is here (lesson-lock.ts): what it teaches, and the ways on. */
function lockedCard(l: { id: string; minutes: number; title: string; does: string }, path: string): HTMLElement {
  const main = el("main", "lc lc-locked"), row = el("div", "lc-failed-row"), back = el("a", "lc-go");
  main.dataset.lesson = l.id;
  back.href = DOOR; back.append(icon(BACK), "Back to Learn");
  row.append(back);
  main.append(header(path, l.minutes, l.title), el("p", undefined, l.does), askForLessons(l.id, path.startsWith("explore-") ? "kids" : path, false), row);
  return main;
}
/** What whoever is on this page gets of `id`, once the sign-in is back. */
const doorOf = async (id: string) => lessonDoor(id, roles() ?? await whoHere());

const asked = check(oneOf([...CONCEPT_HEADS, ...EXPLORE_HEADS].map((h) => h.id)), new URLSearchParams(location.search).get("lesson"));
const conceptHead = CONCEPT_HEADS.find((h) => h.id === asked), youngHead = EXPLORE_HEADS.find((h) => h.id === asked);
const asHead = conceptHead ?? youngHead ?? null;
// a lesson on the gear or a tool comes here only while it looks locked (lesson-lock.ts lessonHref): open, it goes on to its own page
const course: Lesson | null = LESSONS.find((l) => l.id === new URLSearchParams(location.search).get("lesson")) ?? null;
let concept: ConceptLesson | null = null, young: ExploreLesson | null = null, broke = false, ready = false, locked = false, look = false;
const shown = asHead ? frame(asHead) : course ? el("main", "lc") : missing();
document.body.append(shown);
if (asHead) document.title = `${asHead.title} · Qollab Studio Learn`;

const state = () => {
  const lesson = concept ?? young;
  return {
    lesson: lesson?.id ?? null,
    level: young ? "explore" : concept ? "path" : null,
    real: young?.real.lesson ?? null,
    parts: [...document.querySelectorAll<HTMLElement>("[data-part]")].map((s) => s.dataset.part),
    figures: [...live].map(([host, f]) => ({ id: f.id, state: host.dataset.figure, stop: host.dataset.stop ?? null })),
    why: concept?.why.lesson ?? null,
    done: lesson ? learnDone().includes(lesson.id) : false,
    // the lesson's body is on the page (#7460): false on the frame drawn from its head, on the failed card and on "No lesson here"
    ready,
    failed: broke,
    locked,
    // a free look: half the steps, then the card that asks (lesson-lock.ts)
    look,
    still,
  };
};
const finishNow = () => { document.querySelector<HTMLButtonElement>("[data-finish]")?.click(); return state(); };
Object.assign(window, { qlearn: { state, finish: finishNow } });
addCommands([
  { name: "qlearn_lesson", title: "This lesson's parts", group: "Qollab Studio", description: "The concept lesson on this page: its id, its parts in order, its figures (on, off or no-webgl, and the zoom's stop), the lesson one stop down, whether this browser finished it, ready: its body is on the page, and failed: its text didn't load.", execute: state },
  { name: "qlearn_finish", title: "Finish this lesson", group: "Qollab Studio", description: "Marks the lesson on this page done, as its last button does.", execute: finishNow },
]);
mountPalette({ button: true, placeholder: "Lesson…" });

// this page has no shared bar, so it keeps the finished lessons on the account itself
{ const me = signIn(); void lessonsOnAccount(me.token, me.ready); }

// only the asked lesson's body loads, from its own file (#7441), into the frame drawn above
const target = asHead ?? course, door = target ? await doorOf(target.id) : "open";
if (door === "locked") {
  locked = true;
  shown.replaceWith(asHead ? lockedCard(asHead, asHead.path) : lockedCard({ ...course!, title: course!.name }, "setup"));
} else if (course && !asHead) location.replace(course.href);
else if (target && door === "taste") { look = true; taste(target.id); }
const body = locked ? null : conceptHead ? conceptHead.body().then((l) => draw(concept = l, look)) : youngHead ? youngHead.body().then((l) => drawExplore(young = l, look)) : null;
if (body && asHead) { shown.replaceWith(await body.catch(() => { broke = true; return failed(asHead); })); ready = !broke; }
