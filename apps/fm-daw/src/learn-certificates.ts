// Learn's certificates (#7941), on the Learn board (learn-board.ts) above "Finished": a path read to the end gives a
// "Qollab Studio Certified" for that path, and every path read gives one bigger "Knowledge Wizard" over all of them.
// Each is one picture drawn on a canvas (the path, your show name, the date, the Qollab logo), so what you open is what
// prints and what saves. Earned from the lessons done (lessons-done.ts); the day each was first earned is kept beside
// them in this browser, read through a guard. Nothing is checked on a server.
import "./learn-certificates.css";
import { arr, check, num, obj, oneOf } from "@rustybuns/util/guard";
import { iconSvg, LEARN_PATHS, type LearnPath } from "./paths.ts";
import { loadYou } from "./you-keep.ts";
import { showName } from "./you.ts";
import { localMe } from "./ui/me.ts";

export const CERTIFIED_KEY = "qollab-studio:certified";
/** The Knowledge Wizard's id in the kept list: every path at once. */
export const WIZARD = "wizard";
const lessonsOf = (p: LearnPath) => p.groups.flatMap((g) => g.lessons);
/** The paths a certificate can be earned on: each one with lessons. */
const COUNTED = LEARN_PATHS.filter((p) => lessonsOf(p).length > 0);
const IDS = [...COUNTED.map((p) => p.id), WIZARD];
/** When each certificate was first earned here (ms), as stored. */
export const Certified = arr(obj({ id: oneOf(IDS), at: num(0, Number.MAX_SAFE_INTEGER, 0) }), IDS.length, { drop: true });

export type Cert = { id: string; title: string; on: string; paths: readonly LearnPath[]; at: number };

const read = (store: Pick<Storage, "getItem"> | undefined): { id: string; at: number }[] => {
  let saved: unknown = [];
  try { saved = JSON.parse(store?.getItem(CERTIFIED_KEY) ?? "[]"); } catch { /* not JSON: none kept */ }
  return check(Certified, saved) ?? [];
};

/** The certificates `done` earns: one per path read to the end, then the Knowledge Wizard once they all are. The first
 *  time one shows, today is kept as its date. */
export function certificates(done: readonly string[], store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage, now = Date.now()): Cert[] {
  const full = COUNTED.filter((p) => lessonsOf(p).every((l) => done.includes(l.id)));
  const kept = read(store), when = new Map(kept.map((k) => [k.id, k.at]));
  const at = (id: string) => when.get(id) || now;
  const out: Cert[] = full.map((p) => ({ id: p.id, title: "Qollab Studio Certified", on: p.name, paths: [p], at: at(p.id) }));
  if (full.length === COUNTED.length) out.unshift({ id: WIZARD, title: "Knowledge Wizard", on: "Every Qollab Studio Learn path", paths: full, at: at(WIZARD) });
  const fresh = out.filter((c) => !when.get(c.id));
  if (fresh.length && store) {
    try { store.setItem(CERTIFIED_KEY, JSON.stringify([...kept, ...fresh.map((c) => ({ id: c.id, at: c.at }))])); } catch { /* storage off: dated today each time */ }
  }
  return out;
}

// ---- the picture ----
// house colours for this page (#7941): graphite paper, clay the main colour, pine teal a small accent
const GRAPHITE = "#16191b", PAPER = "#1d2124", LINE = "#2f3539", TEXT = "#eef1f2", SOFT = "#a3acb1", CLAY = "#b5774a", PINE = "#2f7f73";
const THICK = '"Russo One", "Arial Black", sans-serif', THIN = '"Exo 2", system-ui, sans-serif';
export const W = 1600, H = 1131;

let logo: Promise<HTMLImageElement | null> | undefined;
/** The Qollab logo: the Q Builder favicon itself (public/favicon.svg), never redrawn. */
const theLogo = () => logo ??= new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(img); img.onerror = () => ok(null);
  img.src = "/favicon.svg";
});

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

/** Draw `c` for `name` on a W×H canvas. */
export async function drawCert(canvas: HTMLCanvasElement, c: Cert, name: string): Promise<void> {
  canvas.width = W; canvas.height = H;
  await Promise.all([document.fonts.load(`64px ${THICK}`), document.fonts.load(`400 28px ${THIN}`), document.fonts.load(`700 28px ${THIN}`)]).catch(() => {});
  const img = await theLogo();
  const g = canvas.getContext("2d");
  if (!g) return;
  const wizard = c.id === WIZARD;
  g.fillStyle = GRAPHITE; g.fillRect(0, 0, W, H);
  // the paper, a clay frame and a thin inner rule
  const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  round(40, 40, W - 80, H - 80, 36); g.fillStyle = PAPER; g.fill();
  g.lineWidth = wizard ? 10 : 6; g.strokeStyle = CLAY; g.stroke();
  round(72, 72, W - 144, H - 144, 24); g.lineWidth = 2; g.strokeStyle = LINE; g.stroke();
  // corner ticks, pine teal
  g.strokeStyle = PINE; g.lineWidth = 4;
  for (const [x, y, dx, dy] of [[96, 96, 1, 1], [W - 96, 96, -1, 1], [96, H - 96, 1, -1], [W - 96, H - 96, -1, -1]] as const) {
    g.beginPath(); g.moveTo(x, y + dy * 40); g.lineTo(x, y); g.lineTo(x + dx * 40, y); g.stroke();
  }
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  // the logo and the word under it
  if (img) g.drawImage(img, W / 2 - 48, 128, 96, 96);
  g.fillStyle = SOFT; g.font = `700 24px ${THIN}`;
  g.fillText("QOLLAB STUDIO · LEARN", W / 2, 268);
  // the title
  g.fillStyle = CLAY; g.font = `${wizard ? 104 : 88}px ${THICK}`;
  g.fillText(c.title, W / 2, 400);
  g.fillStyle = SOFT; g.font = `400 32px ${THIN}`;
  g.fillText("is given to", W / 2, 478);
  // the name, with a clay rule under it
  g.fillStyle = TEXT; g.font = `76px ${THICK}`;
  g.fillText(name, W / 2, 572);
  g.fillStyle = CLAY; g.fillRect(W / 2 - 260, 600, 520, 3);
  g.fillStyle = SOFT; g.font = `400 32px ${THIN}`;
  g.fillText(wizard ? "for reading every path, each lesson to the end:" : "for reading every lesson of the path", W / 2, 664);
  if (wizard) {
    // the paths, in rows of three
    g.fillStyle = TEXT; g.font = `700 30px ${THIN}`;
    const rows: string[][] = [];
    c.paths.forEach((p, i) => (rows[Math.floor(i / 3)] ??= []).push(p.name));
    rows.slice(0, 4).forEach((r, i) => g.fillText(r.join("  ·  "), W / 2, 724 + i * 44));
  } else {
    g.fillStyle = TEXT; g.font = `60px ${THICK}`;
    g.fillText(c.on, W / 2, 750, W - 320);
    const n = lessonsOf(c.paths[0]!).length;
    g.fillStyle = SOFT; g.font = `400 28px ${THIN}`;
    g.fillText(`${n} lesson${n === 1 ? "" : "s"}`, W / 2, 800);
  }
  // the date on the left, the seal on the right
  g.textAlign = "left"; g.fillStyle = SOFT; g.font = `700 20px ${THIN}`;
  g.fillText("DATE", 160, H - 190);
  g.fillStyle = TEXT; g.font = `400 34px ${THIN}`;
  g.fillText(day(c.at), 160, H - 146);
  g.fillStyle = LINE; g.fillRect(160, H - 130, 380, 2);
  const sx = W - 250, sy = H - 200;
  g.beginPath(); g.arc(sx, sy, 78, 0, Math.PI * 2); g.fillStyle = CLAY; g.fill();
  g.beginPath(); g.arc(sx, sy, 64, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = PINE; g.stroke();
  g.textAlign = "center"; g.fillStyle = GRAPHITE; g.font = `${wizard ? 24 : 26}px ${THICK}`;
  g.fillText(wizard ? "WIZARD" : "CERTIFIED", sx, sy + 9);
}

// ---- on the board ----
// lucide (ISC): award, wand-sparkles, printer, download, x
const AWARD = '<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>';
const WAND = '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>';
const PRINT = '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>';
const SAVE = '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>';
const CLOSE = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (cls: string, icon: string, say: string) => {
  const b = el("button", cls);
  b.type = "button"; b.innerHTML = iconSvg(icon, 18); b.append(say);
  return b;
};
const nameNow = () => showName(loadYou(), localMe().name);

/** Open `c` full size: the picture, Print, Save picture, Close. */
export async function openCert(c: Cert): Promise<HTMLDialogElement> {
  const dlg = el("dialog", "lc-dialog");
  dlg.dataset.cert = c.id;
  dlg.setAttribute("aria-label", `${c.title}: ${c.on}`);
  const canvas = el("canvas");
  await drawCert(canvas, c, nameNow());
  const pic = el("img", "lc-picture");
  pic.src = canvas.toDataURL("image/png");
  pic.alt = `${c.title}, ${c.on}, given to ${nameNow()} on ${day(c.at)}`;
  const bar = el("div", "lc-actions");
  const printIt = button("lc-print", PRINT, "Print"), save = el("a", "lc-save"), close = button("lc-close", CLOSE, "Close");
  save.innerHTML = iconSvg(SAVE, 18); save.append("Save picture");
  save.href = pic.src;
  save.download = `${c.title} - ${c.on}.png`.replace(/[^\w .-]+/g, "");
  printIt.addEventListener("click", () => {
    document.body.classList.add("lc-printing");
    addEventListener("afterprint", () => document.body.classList.remove("lc-printing"), { once: true });
    window.print();
  });
  close.addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  bar.append(printIt, save, close);
  dlg.append(pic, bar);
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

/** The board's certificates shelf for `done`, or null before the first is earned. */
export function certShelf(done: readonly string[]): HTMLElement | null {
  const certs = certificates(done);
  if (!certs.length) return null;
  const sec = el("section", "lc-shelf"), h = el("h3");
  h.innerHTML = iconSvg(AWARD, 18); h.append(`Certificates · ${certs.length}`);
  const row = el("div", "lc-row");
  for (const c of certs) {
    const wizard = c.id === WIZARD, b = el("button", wizard ? "lc-cert wizard" : "lc-cert");
    b.type = "button"; b.dataset.cert = c.id;
    const seal = el("span", "lc-seal");
    seal.innerHTML = iconSvg(wizard ? WAND : AWARD, wizard ? 30 : 22);
    const words = el("span", "lc-words");
    words.append(el("span", "lc-title", c.title), el("b", "lc-on", c.on), el("span", "lc-date", day(c.at)));
    b.append(seal, words);
    b.title = `Open ${c.title}: ${c.on}`;
    b.addEventListener("click", () => void openCert(c));
    row.append(b);
  }
  sec.append(h, row);
  return sec;
}
