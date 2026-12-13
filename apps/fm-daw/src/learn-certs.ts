// Learn's certificates (owner, 2026-12-11): every lesson of a path finished earns "Qollab Studio Certified" in that
// path; every path finished earns "Knowledge Wizard". Nothing is kept for them: they read the lessons done
// (lessons-done.ts), so they follow wherever those go. An earned one opens full size in a dialog to print (or save as a
// PDF from the print window); one still to earn says how far along it is. The logo is the house favicon, as it is.
// On screen the earned one is a 3D card (learn-cert-3d.ts) to tilt and turn over; the paper under it is what prints.
import { iconSvg, type LearnPath } from "./paths.ts";
import type { CardFace } from "./learn-cert-3d.ts";

// lucide (ISC): award, wand-sparkles, lock, printer, x, rotate-ccw
const AWARD = '<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>';
const WAND = '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>';
const LOCK = '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';
const PRINT = '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>';
const CLOSE = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const TURN = '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>';

export type Cert = { kind: "path"; path: LearnPath } | { kind: "wizard"; paths: readonly LearnPath[] };
const lessonsOf = (p: LearnPath) => p.groups.flatMap((g) => g.lessons);
const doneIn = (p: LearnPath, done: readonly string[]) => lessonsOf(p).filter((l) => done.includes(l.id)).length;
/** Earned: every lesson of the path (or of every path) finished. */
export const earned = (c: Cert, done: readonly string[]) =>
  (c.kind === "path" ? [c.path] : c.paths).every((p) => lessonsOf(p).length > 0 && doneIn(p, done) === lessonsOf(p).length);

const el = (tag: string, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** One certificate as a small card: the seal, what it is for, and Earned or how far along. */
export function certTile(c: Cert, done: readonly string[], who: () => string | null): HTMLElement {
  const got = earned(c, done), wiz = c.kind === "wizard";
  const t = el(got ? "button" : "div", `lbc-tile${got ? " got" : ""}${wiz ? " wizard" : ""}`);
  t.dataset.cert = wiz ? "wizard" : c.path.id;
  const seal = el("span", "lbc-seal");
  seal.innerHTML = iconSvg(got ? (wiz ? WAND : AWARD) : LOCK, wiz ? 22 : 18);
  const where = wiz
    ? `${c.paths.filter((p) => earned({ kind: "path", path: p }, done)).length} of ${c.paths.length} paths`
    : `${doneIn(c.path, done)} of ${lessonsOf(c.path).length} lessons`;
  t.append(seal, el("span", "lbc-kind", wiz ? "Knowledge Wizard" : "Certified"),
    el("b", "lbc-for", wiz ? "Every path" : c.path.name), el("span", "lbc-state", got ? "Earned · open it" : where));
  if (t instanceof HTMLButtonElement) { t.type = "button"; t.addEventListener("click", () => openCert(c, who)); }
  return t;
}

/** Every path's certificate, then Knowledge Wizard. */
export function certShelf(paths: readonly LearnPath[], done: readonly string[], who: () => string | null): HTMLElement {
  const sec = el("section", "lbc");
  sec.setAttribute("aria-label", "Certificates");
  const h = el("h3", "");
  h.innerHTML = iconSvg(AWARD, 18); h.append("Certificates");
  const row = el("div", "lbc-row");
  for (const p of paths) row.append(certTile({ kind: "path", path: p }, done, who));
  row.append(certTile({ kind: "wizard", paths }, done, who));
  sec.append(h, row);
  return sec;
}

/** The certificate full size, in a dialog with Print and Close. */
export function openCert(c: Cert, who: () => string | null) {
  document.querySelector(".lbc-dialog")?.remove();
  const d = document.createElement("dialog"), wiz = c.kind === "wizard";
  d.className = "lbc-dialog";
  d.setAttribute("aria-label", wiz ? "Knowledge Wizard certificate" : `${c.path.name} certificate`);
  const paper = el("div", `lbc-paper${wiz ? " wizard" : ""}`);
  const logo = document.createElement("img");
  logo.src = "/favicon.svg"; logo.alt = "Qollab Studio"; logo.className = "lbc-logo";
  const seal = el("span", "lbc-big-seal");
  seal.innerHTML = iconSvg(wiz ? WAND : AWARD, 40);
  const date = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const name = who()?.trim() || "A Qollab Studio learner";
  paper.append(logo, el("p", "lbc-house", "Qollab Studio"), el("h2", "lbc-title", wiz ? "Knowledge Wizard" : "Certified"),
    el("p", "lbc-line", "This is to say that"), el("p", "lbc-name", name));
  let small: string;
  if (wiz) {
    small = c.paths.map((p) => p.name).join(" · ");
    paper.append(el("p", "lbc-line", "finished every lesson of every path in Learn:"));
    const ul = el("ul", "lbc-list");
    for (const p of c.paths) ul.append(el("li", "", p.name));
    paper.append(ul);
  } else {
    const n = lessonsOf(c.path).length, min = lessonsOf(c.path).reduce((m, l) => m + l.minutes, 0);
    small = `${n} lessons · about ${Math.round(min / 5) * 5} minutes`;
    paper.append(el("p", "lbc-line", "finished every lesson of"), el("p", "lbc-path", c.path.name), el("p", "lbc-line soft", small));
  }
  paper.append(seal, el("p", "lbc-date", date));
  const bar = el("div", "lbc-bar"), print = document.createElement("button"), close = document.createElement("button");
  print.type = "button"; print.className = "lbc-print"; print.innerHTML = iconSvg(PRINT, 16); print.append("Print or save as PDF");
  close.type = "button"; close.className = "lbc-close"; close.innerHTML = iconSvg(CLOSE, 16); close.append("Close");
  print.addEventListener("click", () => window.print());
  // the card over the paper; until it is up (or with no WebGL) the paper shows
  const box = el("div", "lbc-card"), turn = document.createElement("button");
  turn.type = "button"; turn.className = "lbc-turn"; turn.hidden = true; turn.innerHTML = iconSvg(TURN, 16); turn.append("Turn over");
  const face: CardFace = { wizard: wiz, title: wiz ? "Knowledge Wizard" : "Certified", name, what: wiz ? "Every path" : c.path.name, small, date };
  let card: { turn(): void; dispose(): void } | null = null, gone = false;
  const done = () => { gone = true; card?.dispose(); card = null; d.remove(); };
  void import("./learn-cert-3d.ts").then((m) => m.mountCard(box, face)).then((got) => {
    if (gone) { got?.dispose(); return; }
    card = got;
    if (!got) { box.remove(); return; }
    d.classList.add("has-card"); turn.hidden = false;
    turn.addEventListener("click", () => got.turn());
  }, () => box.remove());
  // gone at once: the dialog's own close event comes a task later
  close.addEventListener("click", () => { d.close(); done(); });
  d.addEventListener("close", done);
  bar.append(turn, print, close);
  d.append(box, paper, bar);
  document.body.append(d);
  d.showModal();
}
