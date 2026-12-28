// The course for a teacher (/course.html): every Learn lesson in the order a class takes it, about how many minutes
// each takes, what it teaches and where it runs, on one page that prints on paper (Print, or Cmd+P). The list is
// paths.ts's LESSON_GROUPS, the one the door's Learn card and each lesson's card read, so they never disagree.
import "./brand.css";
import { lessonHref, roles } from "./lesson-lock.ts";
import { addCommands } from "@rustybuns/util/commands";
import { mountShell } from "./shell.ts";
import { COURSE_MINUTES, ICON, iconSvg, LESSON_GROUPS, LESSONS, pathOf } from "./paths.ts";
import { lessonsDone, onLessonsDone } from "./lessons-done.ts";

// lucide (ISC): printer
const PRINTER = '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>';
const CSS = `
:root { color-scheme: dark; --ink: #f4f1ea; --dim: #a3a7ad; --line: rgba(244,241,234,.16); --tone: #2dd4bf; --bg: #15171b; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.45 var(--q-thin); }
main { max-width: 860px; margin: 0 auto; padding: var(--qs-content) var(--qs-inset) 48px; }
header { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; justify-content: space-between; border-bottom: 2px solid var(--tone); padding-bottom: 12px; }
h1, h2, .n, .name, .tools button { font-family: var(--q-thick); }
h1 { margin: 0; font-weight: 400; font-size: clamp(26px, 5vw, 38px); }
h1 small { display: block; font: 600 14px/1.3 var(--q-thin); color: var(--dim); letter-spacing: .02em; }
.tools { display: flex; gap: 8px; }
.tools a, .tools button { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--ink); font: inherit; text-decoration: none; cursor: pointer; }
.tools button { background: var(--tone); color: #0b1f1c; border-color: var(--tone); font-weight: 700; }
p.how { color: var(--dim); max-width: 64ch; }
h2 { font-size: 15px; letter-spacing: .08em; text-transform: uppercase; color: var(--tone); margin: 28px 0 8px; }
ol { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: 2.2em 1fr auto; gap: 4px 12px; padding: 12px 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
.n { font-weight: 800; font-size: 20px; color: var(--tone); }
.name { font-weight: 700; font-size: 17px; }
.name a { color: inherit; }
.name svg { vertical-align: -3px; margin-left: 6px; color: var(--tone); }
.min { font-weight: 700; white-space: nowrap; }
.does, .learn, .where { grid-column: 2 / 4; margin: 0; }
.does { color: var(--dim); }
.learn { padding-left: 18px; list-style: disc; }
.learn li { display: list-item; padding: 0; border: 0; }
.where { font-size: 13px; color: var(--dim); }
@media print {
  :root { color-scheme: light; --ink: #000; --dim: #333; --line: #bbb; --tone: #0f766e; --bg: #fff; }
  .tools, .qs-shell, #qs-you-panel { display: none !important; }
  main { padding: 0; max-width: none; }
  .name a { text-decoration: none; }
}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const style = document.createElement("style");
style.textContent = CSS;
document.head.append(style);

const TICK = iconSvg(ICON.done, 18);
const groups = LESSON_GROUPS.map((g) => `<h2>${esc(g.say)}</h2><ol>${g.lessons.map((l) => {
  const n = LESSONS.indexOf(l) + 1, where = l.href.startsWith("/studio.html") ? "the gear room" : l.href.startsWith("/jam.html") ? "the studio room, at its gear wall" : pathOf(l.on).name;
  return `<li data-lesson="${l.id}"><span class="n">${n}</span><span class="name"><a href="${esc(lessonHref(l, roles()))}">${esc(l.name)}</a><span class="tick"></span></span><span class="min">${l.minutes} min</span>`
    + `<p class="does">${esc(l.does)}</p><ul class="learn">${l.learn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
    + `<p class="where">Runs in ${esc(where)}${l.signIn ? ", signed in" : ""}. After it, students can ${esc(l.canNow)}.</p></li>`;
}).join("")}</ol>`).join("");

document.getElementById("course")!.innerHTML = `<header><h1><small>Qollab Studio · Learn</small>The course, for teachers</h1>
<div class="tools"><button type="button" id="print">${iconSvg(PRINTER, 18)}Print</button></div></header>
<p class="how">${LESSONS.length} lessons, about ${Math.round(COURSE_MINUTES / 6) / 10} hours in all. Take them in order: each one uses what the one before taught. Every step is checked on the gear as students go, and says why when something is wrong. Each lesson starts with what students will learn, and ends with what they can now do. Nobody needs an account. A tick shows a lesson you finished.</p>
${groups}`;
/** Tick what is finished: again when your account brings more. */
function ticks() {
  const done = lessonsDone();
  for (const li of document.querySelectorAll<HTMLElement>("li[data-lesson]")) li.querySelector(".tick")!.innerHTML = done.includes(li.dataset.lesson ?? "") ? TICK : "";
}
ticks();
onLessonsDone(ticks);
document.getElementById("print")!.addEventListener("click", () => print());

addCommands([
  { name: "qcourse_lessons", title: "The course's lessons", group: "Qollab Studio", description: "Every Learn lesson in course order: its number, id, name, minutes, what it teaches and its address, and whether you finished it.", execute: () => ({ minutes: COURSE_MINUTES, lessons: LESSONS.map((l, i) => ({ n: i + 1, id: l.id, name: l.name, minutes: l.minutes, learn: l.learn, href: l.href, done: lessonsDone().includes(l.id) })) }) },
  { name: "qcourse_print", title: "Print the course", group: "Qollab Studio", description: "Opens the browser's print dialog for this page.", agent: false, execute: () => print() },
]);
// the shared bar (shell.ts): the logo home (the old Front door link), the page's name, the look in settings; its search is Cmd+K
mountShell({ name: "The course", search: "Course…" });
