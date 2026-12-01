// The Table: the playbook between battles, with no clock. A chalkboard round a dummy target (its bow to the right, or
// up on a tall screen): right-drag a line (or the pen and a drag), pick who flies it, Shift for another arm; name it,
// keep it, put up to four in your hand, and Test it over a few seeded drills. The cards themselves are the sim's
// (sim/playbook.ts); this is the board, and where the book is kept (localStorage).
import { ArrowDownToLine, ArrowUpToLine, ArrowLeft, BookmarkPlus, Check, ChevronsDown, ChevronsUp, CircleDashed, Eraser, Footprints, Lock, Minus, FlaskConical, Heart, PenLine, Play, Rocket, Save, Shield, Target, Timer, Trash2, Trophy, Undo2, type IconNode } from "lucide";
import { esc } from "@rustybuns/util";
import { control, icon, keycap, retip, tip } from "./hud.ts";
import { CRAFT_NAME } from "../names.ts";
import { LINES, RING, SHAPES, nudgeLine, type Defense, type ShapeId } from "../sim/shape.ts";
import { LAYERS, TRIGGERS, type LayerName, type Trigger } from "../sim/world.ts";
import { ARM_ROLES, DRILL_SEEDS, HAND_KEYS, HAND_SIZE, MAX_ARMS, armsFrom, drill, fresh, keep, readBook, thinRoute, trimToTarget, type Arm, type ArmRole, type Book, type Card } from "../sim/playbook.ts";
import { PLAYS } from "../sim/plays.ts";
import type { Open } from "../sim/earned.ts";
import { PRESS_ICON, PRESS_NAME, earnCard, openNow, opener, shapeGlyph } from "./earned.ts";
import "./table.css";

const KEY = "fleet-commander.playbook";
export const loadBook = (): Book => readBook(localStorage.getItem(KEY));
const storeBook = (b: Book) => localStorage.setItem(KEY, JSON.stringify(b));
/** Keep a card in the stored book (a new one takes a free place in the hand). */
export const keepCard = (card: Card) => storeBook(keep(loadBook(), card));

export const ARM_COLOR: Record<ArmRole, number> = { bomber: 0x7dffb0, escort: 0x9fd8ff, interceptor: 0xe8c66a };
const ROLE_ICON: Record<ArmRole, IconNode> = { bomber: Target, escort: Shield, interceptor: Rocket };
const hex = (r: ArmRole) => `#${ARM_COLOR[r].toString(16).padStart(6, "0")}`;
const roleName = (r: ArmRole) => `${CRAFT_NAME.navy[r]} (${r})`;
/** The layer an arm flies in: its icon, and the key that steps to it (level sits between). */
const LAYER_PICK: Record<LayerName, { glyph: IconNode; name: string; more: string; key: string }> = {
  high: { glyph: ChevronsUp, name: "High", more: "The next line flies high: it sees further.", key: "/" },
  level: { glyph: Minus, name: "Level", more: "The next line flies level, with the ships.", key: "" },
  low: { glyph: ChevronsDown, name: "Low", more: "The next line flies low: torpedoes from under her belly slip half her point defence.", key: "," },
};

type Point = { x: number; z: number };
const ORIGIN = { x: 0, z: 0, a: 0 };
/** The dummy target: a carrier, bow along +x. */
const HULL = "M230 0 L120 -70 L-170 -90 L-230 -40 L-230 40 L-170 90 L120 70 Z";

/** The arms as chalk, in the target's own frame (x toward its bow, y to starboard). `chips` marks them for the
 *  board: the role at each arm's start (tap to change) and the number where they all wait. */
function chalk(arms: Arm[], chips: boolean, turn = 0): string {
  return arms.map((a, i) => {
    const pts = a.pts.map((p) => `${Math.round(p.f)},${Math.round(p.s)}`).join(" ");
    const first = a.pts[0], last = a.pts[a.pts.length - 1], d = Math.hypot(last.f, last.s) || 1, k = Math.min(1, 250 / d);
    const line = `<polyline class="arm" data-height="${a.layer}" points="${pts}" stroke="${hex(a.role)}"/><line class="run" x1="${last.f}" y1="${last.s}" x2="${last.f * k}" y2="${last.s * k}" stroke="${hex(a.role)}"/>`;
    if (!chips) return `${line}<circle cx="${first.f}" cy="${first.s}" r="90" fill="${hex(a.role)}"/>`;
    const up = (p: { f: number; s: number }) => `translate(${p.f} ${p.s}) rotate(${-turn})`;
    return `${line}<g class="wait" transform="${up(last)}"><circle r="52"/><text y="22">1</text></g>`
      + `<g class="chip" data-arm="${i}" transform="${up(first)}" style="color:${hex(a.role)}"><title>${roleName(a.role)}, ${a.layer}: tap to change</title><circle r="92"/>${icon(ROLE_ICON[a.role], 104, { x: -52, y: -52 })}</g>`;
  }).join("");
}

/** A card as a small picture. */
export function thumb(arms: Arm[]): string {
  // Framed on the drawing and the target, so the lines are as big as the card allows.
  const pts = [...arms.flatMap((a) => a.pts), { f: -230, s: -90 }, { f: 230, s: 90 }];
  const fs = pts.map((p) => p.f), ss = pts.map((p) => p.s), x = Math.min(...fs) - 90, y = Math.min(...ss) - 90;
  return `<svg class="thumb" viewBox="${x} ${y} ${Math.max(...fs) + 90 - x} ${Math.max(...ss) + 90 - y}" aria-hidden="true"><path class="dummy" d="${HULL}"/>${chalk(arms, false)}</svg>`;
}

const roleIcons = (arms: Arm[]) => arms.map((a) => `<span style="color:${hex(a.role)}" ${tip(roleName(a.role))}>${icon(ROLE_ICON[a.role], 16)}</span>`).join("");

/** The debrief's list: the routes sketched live, each one tap from being a card. */
export function sketchList(el: HTMLElement, sketches: Arm[][]) {
  el.hidden = !sketches.length;
  el.innerHTML = sketches.length ? `<ul aria-label="Your sketches">${sketches.map((arms, i) => `<li>${thumb(arms)}<span class="roles">${roleIcons(arms)}</span><button type="button" class="icon" data-sketch="${i}" ${tip(`Keep sketch ${i + 1}`, "Keep this route as a card.")}>${icon(BookmarkPlus)}</button></li>`).join("")}</ul>` : "";
  el.onclick = (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("[data-sketch]") : null;
    if (!b || b.disabled) return;
    keepCard({ ...fresh(loadBook()), arms: sketches[Number(b.dataset.sketch)].slice(0, MAX_ARMS) });
    b.disabled = true; b.innerHTML = icon(Check); retip(b, "Kept", "It's at the Table.");
  };
}

export interface TestResult { wins: number; of: number; time: number | null; hull: number }
/** Fly a card through the drills. `time` is the average of the wins, `hull` of your destroyer at the end of all. */
export function testCard(card: Card): TestResult {
  const runs = DRILL_SEEDS.map((s) => drill(card, s)), won = runs.filter((r) => r.win);
  return { wins: won.length, of: runs.length, time: won.length ? Math.round(won.reduce((n, r) => n + r.t, 0) / won.length) : null, hull: Math.round((runs.reduce((n, r) => n + r.hull, 0) / runs.length) * 100) };
}

// ---------------------------------------------------------------- the screen

const state = {
  /** The card on the board; `id` is empty until it is kept. */
  draft: { id: "", name: "", arms: [] as Arm[] },
  /** The defense on the board: what a kept card carries, and what Zone puts out in battle. */
  def: RING as Defense,
  role: "bomber" as ArmRole,
  layer: "level" as LayerName,
  pen: false,
  stroke: null as Point[] | null,
  join: false,
  result: null as TestResult | null,
  /** The card a second tap on its bin deletes. */
  doomed: "",
  note: "",
  next: null as { label: string; run: () => void } | null,
  back: () => {},
  /** What the player has opened: locked plays show dim, locked shapes and presses cannot be picked. */
  open: openNow() as Open,
};

let root: HTMLElement;
const q = <T extends Element>(s: string) => root.querySelector<T & HTMLElement>(s)!;

const button = (act: string, glyph: IconNode, name: string, key: string, more = "", cls = "icon") => control({ glyph, name, more, key, cls, attrs: `data-act="${act}"`, size: 18 });

function build(el: HTMLElement) {
  root = el;
  root.innerHTML = `<header>${button("back", ArrowLeft, "Back", "Esc")}<h2>The Table</h2><span class="note" role="status"></span>${button("go", Play, "Fight", "G", "", "icon go")}</header>
    <div class="board">
      <svg class="chalk" aria-label="The chalkboard: draw lines round the target"></svg>
      <div class="tools">
        <div class="grp">${ARM_ROLES.map((r, i) => control({ glyph: ROLE_ICON[r], name: roleName(r), more: `Your ${CRAFT_NAME.navy[r]}s fly the next line.`, key: String(i + 1), cls: "ord", attrs: `data-role="${r}" style="color:${hex(r)}"` })).join("")}</div>
        <div class="grp">${LAYERS.slice().reverse().map((l) => control({ ...LAYER_PICK[l], cls: "ord", attrs: `data-height="${l}"` })).join("")}</div>
        <div class="grp">${button("pen", PenLine, "Pen", "P", "Drag to draw. Or right-drag.")}${button("undo", Undo2, "Take back a line", "⌫")}${button("clear", Eraser, "Wipe the board", "C")}</div>
      </div>
      <p class="hint">Draw a line to the target.</p>
    </div>
    <aside>
      <div class="name"><input maxlength="24" aria-label="Card name" placeholder="Name this play">${button("save", Save, "Keep this card", "↵")}${button("test", FlaskConical, "Test", "T", `Fly it ${DRILL_SEEDS.length} times against a screened carrier.`)}</div>
      <div class="result" aria-live="polite"></div>
      <ul class="plays" aria-label="Your plays"></ul>
      <div class="defense" aria-label="Your defense"></div>
      <ol class="hand" aria-label="Your hand"></ol>
      <ul class="book" aria-label="Your cards"></ul>
    </aside>`;
  const svg = q<SVGSVGElement>("svg.chalk");
  const at = (e: PointerEvent): Point | null => {
    const m = svg.querySelector<SVGGElement>("g.field")?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, z: p.y };
  };
  svg.addEventListener("contextmenu", (e) => e.preventDefault());
  svg.addEventListener("pointerdown", (e) => {
    const chip = e.target instanceof Element ? e.target.closest<SVGElement>("[data-arm]") : null;
    if (chip && e.button === 0) {
      const a = state.draft.arms[Number(chip.dataset.arm)];
      a.role = ARM_ROLES[(ARM_ROLES.indexOf(a.role) + 1) % ARM_ROLES.length];
      state.result = null; draw(); return;
    }
    if (!(e.button === 2 || (state.pen && e.button === 0))) return;
    const p = at(e); if (!p) return;
    try { svg.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
    // A finger has no Shift: each line it draws is another arm (undo and wipe take them off).
    state.join = e.shiftKey || e.pointerType === "touch";
    state.stroke = [p];
  });
  svg.addEventListener("pointermove", (e) => {
    const s = state.stroke, p = s && at(e);
    if (!s || !p || Math.hypot(p.x - s[s.length - 1].x, p.z - s[s.length - 1].z) < 40) return;
    s.push(p);
    svg.querySelector("polyline.live")?.setAttribute("points", s.map((p) => `${p.x},${p.z}`).join(" "));
  });
  svg.addEventListener("pointerup", () => { const s = state.stroke; state.stroke = null; if (s) addArm(s, state.join); });
  svg.addEventListener("pointercancel", () => { state.stroke = null; draw(); });

  root.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>("button, [data-load]") : null;
    if (!b) return;
    const { act, role, load, hand, bin, height } = b.dataset;
    if (role) { state.role = ARM_ROLES.find((r) => r === role) ?? state.role; draw(); }
    else if (height) { state.layer = LAYERS.find((l) => l === height) ?? state.layer; draw(); }
    else if (hand) toggleHand(hand);
    else if (bin) remove(bin);
    else if (load) open(load);
    else if (act === "back") state.back();
    else if (act === "go") state.next?.run();
    else if (act === "pen") { state.pen = !state.pen; draw(); }
    else if (act === "undo") { state.draft.arms.pop(); state.result = null; draw(); }
    else if (act === "clear") { state.draft = { id: "", name: "", arms: [] }; state.result = null; draw(); }
    else if (act === "save") save();
    else if (b.dataset.shape !== undefined) setDef({ ...state.def, shape: SHAPES.find((s) => s === b.dataset.shape) });
    else if (b.dataset.line) setDef({ ...state.def, line: LINES.find((l) => l === b.dataset.line) ?? state.def.line });
    else if (b.dataset.press) togglePress(TRIGGERS.find((t) => t === b.dataset.press));
    else if (act === "danger") setDef({ ...state.def, danger: !state.def.danger });
    else if (act === "test") test();
  });
  q<HTMLInputElement>("input").addEventListener("input", () => { state.draft.name = q<HTMLInputElement>("input").value; });
  document.addEventListener("keydown", (e) => {
    if (root.hidden || e.metaKey || e.ctrlKey || (e.target instanceof Element && e.target.closest(".rb-pal"))) return;
    if (e.target instanceof HTMLInputElement) { if (e.key === "Enter") save(); return; }
    const n = Number(e.key);
    if (n >= 1 && n <= ARM_ROLES.length) state.role = ARM_ROLES[n - 1];
    else if (e.key.toLowerCase() === "p") state.pen = !state.pen;
    else if (e.key === "/" || e.key === ",") { e.preventDefault(); state.layer = LAYERS[Math.max(0, Math.min(2, LAYERS.indexOf(state.layer) + (e.key === "/" ? 1 : -1)))]; }
    else if (e.key === "Backspace") { state.draft.arms.pop(); state.result = null; }
    else if (e.key === "Escape") return state.back();
    else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) return save();
    else if (e.key.toLowerCase() === "t") return test();
    else if (e.key.toLowerCase() === "g") return void state.next?.run();
    else if (e.key.toLowerCase() === "c") { state.draft = { id: "", name: "", arms: [] }; state.result = null; }
    else if (e.key.toLowerCase() === "f") return setDef({ ...state.def, shape: nextShape(state.def.shape) });
    else if (e.key === "-" || e.key === "_") return setDef(nudgeLine(state.def, -1));
    else if (e.key === "=" || e.key === "+") return setDef(nudgeLine(state.def, 1));
    else if (n >= 4 && n <= 6) return pressOpen(TRIGGERS[n - 4]) ? togglePress(TRIGGERS[n - 4]) : void 0;
    else if (e.key.toLowerCase() === "d") return setDef({ ...state.def, danger: !state.def.danger });
    else return;
    draw();
  });
  addEventListener("resize", () => { if (!root.hidden) draw(); });
}

function addArm(stroke: Point[], join: boolean) {
  const far = stroke.some((p) => Math.hypot(p.x - stroke[0].x, p.z - stroke[0].z) > 150);
  if (!far) return draw();
  const [arm] = armsFrom(ORIGIN, trimToTarget(thinRoute(stroke), ORIGIN), [state.role], state.layer);
  if (join && state.draft.arms.length >= MAX_ARMS) state.note = `A card holds ${MAX_ARMS} lines.`;
  else state.draft.arms = join ? [...state.draft.arms, arm] : [arm];
  state.result = null;
  draw();
}

function save() {
  const d = state.draft;
  if (!d.arms.length) { state.note = "Draw a line first."; return draw(); }
  const book = loadBook(), made = fresh(book);
  d.id ||= made.id;
  d.name = d.name.trim() || made.name;
  keepCard({ id: d.id, name: d.name, arms: d.arms, defense: plain(state.def) ? undefined : state.def });
  const key = HAND_KEYS[loadBook().hand.indexOf(d.id)];
  state.note = key ? `Kept. Key ${key} calls it.` : "Kept. Your hand is full.";
  draw();
}

function open(id: string) {
  const c = loadBook().cards.find((c) => c.id === id);
  if (!c) return;
  state.draft = { id: c.id, name: c.name, arms: c.arms.map((a) => ({ ...a })) };
  if (c.defense) { state.def = c.defense; storeBook({ ...loadBook(), defense: c.defense }); }
  state.result = null;
  draw();
}

function toggleHand(id: string) {
  const b = loadBook();
  if (b.hand.includes(id)) storeBook({ ...b, hand: b.hand.filter((h) => h !== id) });
  else if (b.hand.length < HAND_SIZE) storeBook({ ...b, hand: [...b.hand, id] });
  else state.note = "Your hand is full: take one out first.";
  draw();
}

function remove(id: string) {
  if (state.doomed !== id) { state.doomed = id; return draw(); }
  const b = loadBook();
  storeBook({ ...b, cards: b.cards.filter((c) => c.id !== id), hand: b.hand.filter((h) => h !== id) });
  state.doomed = "";
  if (state.draft.id === id) state.draft = { id: "", name: "", arms: [] };
  draw();
}

function test() {
  if (!state.draft.arms.length) { state.note = "Draw a line first."; return draw(); }
  const card = { id: "test", name: state.draft.name.trim().slice(0, 24) || "Test", arms: state.draft.arms };
  q(".result").innerHTML = `<span class="busy" aria-label="Flying">${icon(FlaskConical)}…</span>`;
  // A beat first, so the word is on screen before the drills hold the page.
  setTimeout(() => { state.result = testCard(card); draw(); }, 30);
}

function draw() {
  const d = state.draft, book = loadBook(), svg = q<SVGSVGElement>("svg.chalk"), board = q(".board");
  // A tall board stands the target on end, bow up.
  const tall = board.clientHeight > board.clientWidth, turn = tall ? -90 : 0;
  svg.setAttribute("viewBox", tall ? "-1100 -1600 2200 3200" : "-1600 -1100 3200 2200");
  svg.innerHTML = `<g class="field" transform="rotate(${turn})"><circle class="ring" r="650"/><circle class="ring" r="1250"/><path class="dummy" d="${HULL}"/>`
    + `<g transform="translate(300 0) rotate(${-turn})"><text class="bow">bow</text></g>${chalk(d.arms, true, turn)}<polyline class="arm live" points="" stroke="${hex(state.role)}"/></g>`;
  for (const b of root.querySelectorAll<HTMLElement>("[data-role]")) b.classList.toggle("on", b.dataset.role === state.role);
  for (const b of root.querySelectorAll<HTMLElement>("button[data-height]")) b.classList.toggle("on", b.dataset.height === state.layer);
  q('[data-act="pen"]').classList.toggle("on", state.pen);
  q(".hint").hidden = d.arms.length > 0;
  const input = q<HTMLInputElement>("input");
  if (input.value !== d.name) input.value = d.name;
  q(".note").textContent = state.note;
  const r = state.result;
  const stat = (glyph: IconNode, value: string, name: string) => `<span ${tip(name)}>${icon(glyph, 16)}<b class="num">${value}</b></span>`;
  q(".result").innerHTML = r ? stat(Trophy, `${r.wins}/${r.of}`, "Drills won") + stat(Timer, r.time === null ? "–" : `${r.time} s`, "Average time to win") + stat(Heart, `${r.hull}%`, "Your destroyer's hull left, on average") : "";
  q(".hand").innerHTML = HAND_KEYS.map((key, i) => {
    const c = book.cards.find((c) => c.id === book.hand[i]);
    return c ? `<li data-load="${esc(c.id)}" ${tip(c.name, "Put it on the board.", key)}><kbd>${key}</kbd>${thumb(c.arms)}</li>` : `<li class="empty"><kbd>${key}</kbd></li>`;
  }).join("");
  q(".book").innerHTML = book.cards.map((c) => {
    const slot = book.hand.indexOf(c.id), doomed = state.doomed === c.id;
    return `<li class="${c.id === d.id ? "on" : ""}"><button type="button" class="pick" data-load="${esc(c.id)}" ${tip(c.name, "Put it on the board.")}>${thumb(c.arms)}</button>`
      + `<button type="button" class="icon${slot >= 0 ? " on" : ""}" data-hand="${esc(c.id)}" ${slot >= 0 ? tip("Take it out of your hand", "", HAND_KEYS[slot]) : tip("Put it in your hand")}>${slot >= 0 ? keycap(HAND_KEYS[slot]) : icon(BookmarkPlus)}</button>`
      + `<button type="button" class="icon${doomed ? " doomed" : ""}" data-bin="${esc(c.id)}" ${tip(doomed ? "Tap again to delete" : "Delete")}>${icon(Trash2)}</button></li>`;
  }).join("");
  q(".plays").innerHTML = PLAYS.map((p) => earnCard({ k: "play", id: p.id }, state.open.plays.has(p.id) ? "open" : "locked")).join("");
  drawDefense();
  const go = q('[data-act="go"]');
  go.hidden = !state.next;
  retip(go, state.next?.label ?? "Fight", "", "G");
  state.note = "";
}

// ---------------------------------------------------------------- the defense

/** The shapes in the order F steps through them; none is the ring round the flagship. */
const SHAPE_PICKS: (ShapeId | undefined)[] = [undefined, ...SHAPES];
const nextShape = (s: ShapeId | undefined) => { const open = SHAPE_PICKS.filter(shapeOpen); return open[(open.indexOf(s) + 1) % open.length]; };
const LINE_ICON = { deep: ArrowDownToLine, mid: Minus, high: ArrowUpToLine } as const;
const LINE_MORE = { deep: "Close to the flagship: safe, but the middle is theirs.", mid: "Halfway out.", high: "Out toward them: catches them early, leaves space behind." } as const;
/** A plain ring at a mid line with nothing on is no defense to carry: a card keeps its old meaning. */
const plain = (d: Defense) => !d.shape && d.line === "mid" && !d.press.length && !d.danger;

function setDef(d: Defense) {
  state.def = d;
  storeBook({ ...loadBook(), defense: d });
  draw();
}
function togglePress(t: Trigger | undefined) {
  if (!t) return;
  setDef({ ...state.def, press: state.def.press.includes(t) ? state.def.press.filter((p) => p !== t) : [...state.def.press, t] });
}

/** The shapes and presses won so far: a locked one is dim, with a lock, and cannot be picked. */
const shapeOpen = (s: ShapeId | undefined) => !s || state.open.shapes.has(s);
const pressOpen = (t: Trigger) => state.open.press.has(t);
const locked = (html: string, why: string) => html.replace('class="ord', 'disabled class="ord locked').replace(/data-more="[^"]*"/, `data-more="${esc(why)}"`).replace("</button>", `${icon(Lock, 12, { class: "lk" })}</button>`);

function drawDefense() {
  const d = state.def, on = (b: boolean) => (b ? "ord on" : "ord");
  const shapes = SHAPE_PICKS.map((s) => {
    const c = control({ glyph: s ? shapeGlyph(s) : CircleDashed, name: s ? `Shape ${s}` : "No shape", more: s ? "Your fighter wings in bands from the flagship out: back, middle, front." : "Your fighter wings spread round the flagship.", key: "F", cls: on(d.shape === s), attrs: `data-shape="${s ?? ""}"` });
    return s && !shapeOpen(s) ? locked(c, `Win ${opener({ k: "shape", id: s })} to open it.`) : c;
  });
  const lines = LINES.map((l) => control({ glyph: LINE_ICON[l], name: `${l[0].toUpperCase()}${l.slice(1)} line`, more: LINE_MORE[l], key: l === "deep" ? "-" : l === "high" ? "=" : "", cls: on(d.line === l), attrs: `data-line="${l}"` }));
  const press = TRIGGERS.map((t, i) => {
    const c = control({ glyph: PRESS_ICON[t], name: PRESS_NAME[t][0], more: `${PRESS_NAME[t][1]} A few seconds, then back to its band.`, key: String(4 + i), cls: on(d.press.includes(t)), attrs: `data-press="${t}"` });
    return pressOpen(t) ? c : locked(c, `Win ${opener({ k: "press", id: t })} to open it.`);
  });
  const danger = control({ glyph: Footprints, name: "Danger man", more: "One wing marks their bombers all the time; the rest hold the shape.", key: "D", cls: on(d.danger), attrs: `data-act="danger"` });
  q(".defense").innerHTML = [shapes, lines, [...press, danger]].map((g) => `<div class="grp">${g.join("")}</div>`).join("");
}

/** Show the Table. `next` is the battle waiting behind it (none from the menu). */
export function showTable(el: HTMLElement, opts: { next: { label: string; run: () => void } | null; back: () => void }) {
  if (!root) build(el);
  state.next = opts.next; state.back = opts.back; state.stroke = null; state.doomed = "";
  state.def = loadBook().defense ?? RING;
  state.open = openNow();
  draw();
}

export const tableState = () => ({ draft: state.draft, role: state.role, pen: state.pen, result: state.result, next: state.next?.label ?? null,
  /** The plays on the Table's list, open and locked, as the player sees them. */
  plays: [...root.querySelectorAll<HTMLElement>(".plays [data-earn]")].map((li) => ({ id: li.dataset.earn ?? "", locked: li.classList.contains("locked") })) });
