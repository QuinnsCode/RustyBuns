// Stage: a game's scene in one window. Open a scene, scrub it on the timeline, move a camera key or a light in the
// inspector or by its handle in the view, add a clip to someone, and watch the game's own renderer redraw it, then save:
// the edit is a change to the scene's JSON file.
//
//   ?app=fleet-commander&scene=launch-reveal&t=6    opens that scene holding second 6
//
// window.stage (state, open, seek, moveKey, save) is the probe handle; the scene tools are commands (agent.ts).
import { Clapperboard, createElement, Lightbulb, Orbit, Pause, Play, Save, Undo2, type IconNode } from "lucide";
import { addCommands } from "@rustybuns/util/commands";
import { arr, num, obj, opt, str } from "@rustybuns/util/guard";
import { getJson, readJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { QProfiler } from "@rustybuns/util/lab/profiler";
import type { SceneShot } from "@rustybuns/util/director";
import { CURVES, regionEnd, snap } from "@rustybuns/util/lab/timeline";
import { problems as checkList, type SceneLamp } from "@rustybuns/util/lab/shotlist";
import { cinemaTools, type StudioHost } from "./agent.ts";
import { Cinema, sayTake } from "./cinema.ts";
import { Edit, getAt, type Handle, type Path, type Vec } from "./edit.ts";
import type { Json } from "./format.ts";
import { game, type Game, type GameStage } from "./games.ts";
import { arms, drag, FreeCamera, grab, project, vec, viewOf, type View } from "./handles.ts";
import "../../fm-daw/src/brand.css";
import "./style.css";

const Listing = arr(obj({ app: str(64), scenes: arr(obj({ id: str(64), about: str(400), seconds: num(0, 600), order: num(0, 1e9), broken: opt(str(2000)) }), 500) }), 200);
const Saved = obj({ saved: opt(str(300)), bytes: opt(num(0, 1e9)), problems: opt(arr(str(2000), 200)) });
type Scenes = ReturnType<typeof Listing>[number]["scenes"];

const $ = <T extends Element>(sel: string, kind: new () => T): T => {
  const el = document.querySelector(sel);
  if (!(el instanceof kind)) throw new Error(`stage: no ${sel}`);
  return el;
};
/** An element: `text` its words, `className` its class, anything else an attribute (`ariaLabel` is aria-label). */
type Props = { className?: string; textContent?: string; [attr: string]: string | undefined };
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === "textContent") el.textContent = v;
    else if (k === "className") el.className = v;
    else el.setAttribute(k === "ariaLabel" ? "aria-label" : k, v);
  }
  el.append(...kids);
  return el;
};
const icon = (node: IconNode) => createElement(node, { "aria-hidden": "true", width: 18, height: 18 });
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

const ui = {
  game: $("#game", HTMLSelectElement), scene: $("#scene", HTMLSelectElement),
  play: $("#play", HTMLButtonElement), undo: $("#undo", HTMLButtonElement), save: $("#save", HTMLButtonElement), lamp: $("#lamp", HTMLButtonElement),
  free: $("#free", HTMLButtonElement), clip: $("#clip", HTMLButtonElement), handles: $("#handles", SVGSVGElement),
  outline: $("#outline", HTMLElement), inspector: $("#inspector", HTMLElement), canvas: $("#view", HTMLCanvasElement),
  line: $("#line", HTMLElement), cards: $("#cards", HTMLElement), readout: $("#readout", HTMLElement),
  timeline: $("#timeline", HTMLElement), status: $("#status", HTMLElement),
};
ui.play.prepend(icon(Play));
ui.undo.prepend(icon(Undo2));
ui.save.prepend(icon(Save));
ui.lamp.prepend(icon(Lightbulb));
ui.clip.prepend(icon(Clapperboard));
ui.free.prepend(icon(Orbit));

const cinema = new Cinema();
let listing: ReturnType<typeof Listing> = [];
let open: { game: Game; view: GameStage; edit: Edit } | null = null;
let drafting = false;
/** What the inspector shows: a take, a light, a clip, the scene's look, or nothing. */
let picked: { kind: "take" | "light" | "clip"; i: number } | { kind: "look" } | null = null;
/** The studio's own camera while it stands back from the scene's, else null. */
let free: FreeCamera | null = null;
/** The handle whose arms show, by its id. */
let handleOn: string | null = null;
/** The drag under way: the shot it began in (the view holds still until it is let go), and where the pointer takes it. */
let held: { shot: SceneShot; handle: Handle; to: (x: number, y: number) => Vec; moved: boolean } | null = null;

const say = (text: string, bad = false) => { ui.status.textContent = text; ui.status.classList.toggle("bad", bad); };
const scenes = (): Scenes => listing.find((g) => g.app === open?.game.app)?.scenes ?? [];

// --- opening and saving ------------------------------------------------------------------------------------------

async function loadListing(): Promise<void> {
  listing = (await getJson("/api/games", Listing)) ?? [];
  ui.game.replaceChildren(...listing.map((g) => h("option", { value: g.app, textContent: g.app })));
  if (!listing.length) say("No game has scenes yet: add apps/<app>/scenes/*.json and src/story/anchors.ts.", true);
}

function fillScenes(app: string, id?: string): void {
  const list = listing.find((g) => g.app === app)?.scenes ?? [];
  ui.scene.replaceChildren(...list.map((s) => h("option", { value: s.id, textContent: s.broken ? `${s.id} (broken)` : `${s.id} · ${s.seconds} s` })));
  if (id) ui.scene.value = id;
}

async function openScene(app: string, id: string, t: number | null = null): Promise<string | null> {
  if (open?.edit.dirty && !drafting && !confirm(`${open.edit.id} has unsaved edits. Open ${id} anyway?`)) return "kept the unsaved scene open";
  const g = open?.game.app === app ? open.game : await game(app);
  if (!g) return `${app} has no src/story/anchors.ts and stage.ts`;
  const res = await fetch(`/api/scene?app=${encodeURIComponent(app)}&id=${encodeURIComponent(id)}`).catch(() => null);
  const file: unknown = res?.ok ? await res.json().catch(() => null) : null;
  if (file === null) return `${app} has no scene "${id}"`;
  let edit: Edit;
  try { edit = new Edit(app, id, file, g.story); } catch (e) { return e instanceof Error ? e.message : String(e); }
  const view = open?.game.app === app ? open.view : g.stage(ui.canvas);
  open = { game: g, view, edit };
  drafting = false;
  await view.load(edit.compiled);
  cinema.play(edit, t ?? 0);
  if (t === null) cinema.director.paused = true;
  ui.game.value = app;
  fillScenes(app, id);
  picked = null;
  handleOn = null;
  if (free) stepBack(free);
  history.replaceState(null, "", `?app=${app}&scene=${id}`);
  say(`${id}: ${edit.list.about ?? ""}`);
  render();
  return null;
}

async function save(): Promise<string> {
  if (!open) return "nothing open";
  if (drafting) return "a draft plays only; open a scene to save";
  const { edit } = open;
  const res = await fetch(`/api/scene?app=${edit.app}&id=${edit.id}`, { method: "PUT", body: edit.text(), headers: { "content-type": "application/json" } }).catch(() => null);
  const body = res ? await readJson(res, Saved) : null;
  if (!res?.ok || !body?.saved) { const why = body?.problems?.join("; ") ?? "the dev server didn't answer"; say(`Not saved: ${why}`, true); return why; }
  edit.markSaved();
  say(`Saved ${body.saved}`);
  render();
  return body.saved;
}

/** Applies an edit: the scene replays from the same second, or the problem is shown and nothing changes. */
function change(path: Path, value: Json | undefined, joined = false): string[] {
  if (!open) return ["nothing open"];
  const bad = open.edit.set(path, value, joined);
  if (bad.length) say(bad.join("; "), true);
  else { cinema.reload(); say(`Edited ${path.join(".")} (unsaved)`); }
  render();
  return bad;
}

// --- drawing -----------------------------------------------------------------------------------------------------

function vecInputs(label: string, at: Vec, set: (v: Vec) => void): HTMLElement {
  const row = h("div", { className: "field vec" }, h("span", { textContent: label }));
  at.forEach((n, axis) => {
    const input = h("input", { type: "number", step: "0.5", value: String(n), ariaLabel: `${label} ${"xyz"[axis]}` });
    input.addEventListener("change", () => { const v: Vec = [...at]; v[axis] = Number(input.value); set(v); });
    row.append(input);
  });
  return row;
}
function numInput(label: string, n: number, step: string, set: (v: number) => void): HTMLElement {
  const input = h("input", { type: "number", step, value: String(n), ariaLabel: label });
  input.addEventListener("change", () => set(Number(input.value)));
  return h("label", { className: "field" }, h("span", { textContent: label }), input);
}
function colorInput(label: string, hex: string, set: (v: string) => void): HTMLElement {
  const input = h("input", { type: "color", value: hex, ariaLabel: label });
  input.addEventListener("change", () => set(input.value));
  return h("label", { className: "field" }, h("span", { textContent: label }), input);
}

function choice(label: string, value: string, of: readonly string[], onPick: (v: string) => void): HTMLElement {
  const pick = h("select", { ariaLabel: label }, ...of.map((o) => h("option", { value: o, textContent: o })));
  pick.value = value;
  pick.addEventListener("change", () => onPick(pick.value));
  return h("label", { className: "field" }, h("span", { textContent: label }), pick);
}

function drawOutline(): void {
  if (!open) { ui.outline.replaceChildren(); return; }
  const l = open.edit.list, live = open.edit.live(cinema.t);
  const item = (text: string, sel: typeof picked, isLive: boolean, onPick: () => void) => {
    const b = h("button", { type: "button", className: "row", textContent: text });
    b.classList.toggle("live", isLive);
    b.setAttribute("aria-current", String(JSON.stringify(sel) === JSON.stringify(picked)));
    b.addEventListener("click", onPick);
    return b;
  };
  let start = 0;
  const takes = l.takes.map((t, i) => {
    const at = start; start += t.seconds;
    return item(`${i + 1}. ${t.shot} · ${f2(t.seconds)} s`, { kind: "take", i }, live.has(`take.${i}`), () => { picked = { kind: "take", i }; cinema.hold(at + 0.001); render(); });
  });
  const lights = (l.look?.lights ?? []).map((g, i) => item(`${g.name}`, { kind: "light", i }, true, () => { picked = { kind: "light", i }; render(); }));
  const clips = (l.clips ?? []).map((k, i) => item(`${k.on}: ${"clip" in k ? k.clip : "move"} · ${f2(k.at)} s`, { kind: "clip", i }, live.has(`clip.${i}`), () => { pickClip(i); }));
  ui.outline.replaceChildren(
    h("h2", { textContent: "Takes" }), ...takes,
    h("h2", { textContent: "Look" }), item("Sky, sun and fog", { kind: "look" }, true, () => { picked = { kind: "look" }; render(); }), ...lights,
    ...(clips.length ? [h("h2", { textContent: "Clips" }), ...clips] : []),
    h("h2", { textContent: "Cast" }), ...Object.entries(l.cast).map(([k, a]) => h("p", { className: "cast", textContent: `${k} = ${a}` })),
  );
}

function drawInspector(): void {
  if (!open || !picked) { ui.inspector.replaceChildren(h("p", { className: "hint", textContent: "Pick a take, a light or a clip to edit it." })); return; }
  const e = open.edit, l = e.list;
  if (picked.kind === "take") {
    const i = picked.i, t = l.takes[i];
    if (!t) { picked = null; return drawInspector(); }
    const keys = e.keys().filter((k) => k.take === i);
    ui.inspector.replaceChildren(
      h("h2", { textContent: `Take ${i + 1}: ${t.shot}` }), h("p", { className: "says", textContent: sayTake(t, l.cast) }),
      ...keys.map((k) => vecInputs(typeof k.on === "string" ? `${k.field} off ${k.on}` : k.field, k.at, (v) => change(k.path, v))),
      ...(keys.length ? [] : [h("p", { className: "hint", textContent: "This take's points follow cast names; give one as [x, y, z] in the file to key it here." })]),
      ...(typeof t.lens === "number" ? [numInput("lens", t.lens, "1", (v) => change(["takes", i, "lens"], v))] : []),
    );
    return;
  }
  if (picked.kind === "light") {
    const i = picked.i, g: SceneLamp | undefined = l.look?.lights?.[i];
    if (!g) { picked = null; return drawInspector(); }
    const at = getAt(e.doc, ["look", "lights", i, "at"]);
    const where = Array.isArray(at) && at.length === 3 && at.every((n) => typeof n === "number")
      ? vecInputs("at", [Number(at[0]), Number(at[1]), Number(at[2])], (v) => change(["look", "lights", i, "at"], v))
      : h("p", { className: "hint", textContent: `Stands at ${JSON.stringify(at)}.` });
    const pin = h("button", { type: "button", className: "ghost", textContent: "Pin here as [x, y, z]" });
    pin.addEventListener("click", () => { const p = e.compiled.point(g.at, cinema.t); change(["look", "lights", i, "at"], [p.x, p.y, p.z].map((n) => Math.round(n * 10) / 10)); });
    const drop = h("button", { type: "button", className: "ghost", textContent: "Remove light" });
    drop.addEventListener("click", () => { picked = null; change(["look", "lights", i], undefined); });
    ui.inspector.replaceChildren(h("h2", { textContent: `Light: ${g.name}` }), where, pin,
      colorInput("color", g.color, (v) => change(["look", "lights", i, "color"], v)),
      numInput("intensity", g.intensity, "5", (v) => change(["look", "lights", i, "intensity"], v)), drop);
    return;
  }
  if (picked.kind === "clip") { drawClip(picked.i); return; }
  const look = l.look ?? {}, sun = look.sun ?? { color: "#fff1dc", intensity: 1.6, from: [40, 80, 55] satisfies Vec };
  const sunFrom: Vec = [sun.from[0], sun.from[1], sun.from[2]];
  const amb = look.ambient ?? { sky: "#b8d4ff", ground: "#1a1410", intensity: 1.3 };
  ui.inspector.replaceChildren(h("h2", { textContent: "The scene's look" }),
    colorInput("sky", look.sky ?? "#02040a", (v) => change(["look", "sky"], v)),
    colorInput("sun color", sun.color ?? "#fff1dc", (v) => change(["look", "sun"], { color: v, intensity: sun.intensity, from: sun.from })),
    numInput("sun", sun.intensity, "0.1", (v) => change(["look", "sun"], { color: sun.color ?? "#fff1dc", intensity: v, from: sun.from })),
    vecInputs("sun from", sunFrom, (v) => change(["look", "sun"], { color: sun.color ?? "#fff1dc", intensity: sun.intensity, from: v })),
    numInput("sky bounce", amb.intensity, "0.1", (v) => change(["look", "ambient"], { sky: amb.sky ?? "#b8d4ff", ground: amb.ground ?? "#1a1410", intensity: v })),
    numInput("exposure", look.exposure ?? 1, "0.05", (v) => change(["look", "exposure"], v)));
}

/** The inspector for clip `i`: who it is on, what it plays, when, and how it comes in and goes. */
function drawClip(i: number): void {
  if (!open) return;
  const e = open.edit, k = e.list.clips?.[i], at = (field: string): Path => ["clips", i, field];
  if (!k) { picked = null; return drawInspector(); }
  const who = e.actors().filter((a) => a.named), names = Object.keys(who.find((a) => a.name === k.on)?.clips ?? {});
  const number = (label: string, field: string, n: number, step: string) => numInput(label, n, step, (v) => change(at(field), v));
  const drop = h("button", { type: "button", className: "ghost", textContent: "Remove clip" });
  drop.addEventListener("click", () => { picked = null; change(["clips", i], undefined); });
  const hold = h("input", { type: "checkbox", ariaLabel: "hold" });
  hold.checked = "clip" in k && k.hold === true;
  hold.addEventListener("change", () => change(at("hold"), hold.checked ? true : undefined));
  ui.inspector.replaceChildren(h("h2", { textContent: `Clip on ${k.on}` }),
    // Someone else may not have this clip: only those who do are offered.
    choice("on", k.on, who.filter((a) => "move" in k || Object.hasOwn(a.clips, k.clip)).map((a) => a.name), (v) => change(at("on"), v)),
    ...("clip" in k ? [choice("clip", k.clip, names, (v) => change(at("clip"), v))] : [vecInputs("move", [...k.move], (v) => change(at("move"), v)), number("turn", "turn", k.turn ?? 0, "0.1")]),
    number("starts", "at", k.at, "0.1"), number("seconds", "seconds", k.seconds, "0.1"),
    choice("curve", k.curve ?? "linear", CURVES, (v) => change(at("curve"), v)),
    ...("clip" in k ? [
      number("times", "times", k.times ?? 1, "0.5"), number("fade in", "fadeIn", k.fadeIn ?? 0, "0.05"), number("fade out", "fadeOut", k.fadeOut ?? 0, "0.05"),
      choice("body", k.mask ?? "full", ["full", "upper", "lower"], (v) => change(at("mask"), v)),
      h("label", { className: "field" }, h("span", { textContent: "hold" }), hold), h("p", { className: "hint", textContent: "Hold keeps the last pose after it ends." }),
    ] : [h("p", { className: "hint", textContent: "Drag its end in the view, or type how far." })]), drop);
}
function pickClip(i: number): void {
  const k = open?.edit.list.clips?.[i];
  if (!k) return;
  picked = { kind: "clip", i };
  handleOn = "move" in k ? `clip.${i}` : null;
  render();
}

const PX = () => Math.max(40, (ui.timeline.clientWidth - 110) / Math.max(1, open?.edit.list.seconds ?? 1));
function drawTimeline(): void {
  if (!open) { ui.timeline.replaceChildren(); return; }
  const e = open.edit, px = PX(), live = e.live(cinema.t);
  const ruler = h("div", { className: "lane ruler" }, h("span", { className: "name", textContent: "" }));
  const track = h("div", { className: "track" });
  for (let s = 0; s <= e.list.seconds; s++) track.append(h("span", { className: "tick", textContent: `${s}`, style: `left:${s * px}px` }));
  ruler.append(track);
  const lanes = e.tracks().lanes.map((lane) => {
    const row = h("div", { className: `lane ${lane.id.startsWith("cast.") ? "actor" : lane.id}` }, h("span", { className: "name", textContent: lane.name, title: lane.name }));
    const tr = h("div", { className: "track" });
    for (const r of lane.regions) {
      const b = h("div", { className: "region", textContent: r.clip, title: r.clip, style: `left:${r.start * px}px;width:${Math.max(4, (regionEnd(r) - r.start) * px - 2)}px` });
      b.classList.toggle("live", live.has(r.id));
      if (r.id.startsWith("clip.")) { b.classList.add("clip"); b.classList.toggle("picked", picked?.kind === "clip" && r.id === `clip.${picked.i}`); b.dataset.clip = r.id.slice(5); }
      tr.append(b);
    }
    row.append(tr);
    return row;
  });
  const head = h("div", { className: "playhead", style: `left:${110 + cinema.t * px}px` });
  ui.timeline.replaceChildren(ruler, ...lanes, head);
}

function drawReadout(): void {
  ui.play.replaceChildren(icon(cinema.playing ? Pause : Play), cinema.playing ? "Pause" : "Play");
  ui.save.disabled = !open || drafting || !open.edit.dirty;
  ui.undo.disabled = !open;
  const f = cinema.director.frame, e = open?.edit;
  ui.readout.textContent = e ? `${f2(cinema.t)} / ${e.list.seconds} s · take ${(f.reel?.take ?? 0) + 1} of ${e.list.takes.length}${drafting ? " · draft" : e.dirty ? " · unsaved" : ""}` : "";
  ui.line.hidden = !f.line;
  ui.line.textContent = f.line ? (f.line.who ? `${f.line.who}: ${f.line.text}` : f.line.text) : "";
  ui.cards.replaceChildren(...f.cards.map(({ card }) => h("div", { className: "card" }, h("strong", { textContent: card.text }), h("span", { textContent: card.sub ?? "" }))));
}

// --- the handles --------------------------------------------------------------------------------------------------

const s = (tag: string, attrs: { [k: string]: string | number }, text = ""): SVGElement => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.textContent = text;
  return el;
};
/** The shot the view is drawn through: the one a drag began in, the studio's own, or the scene's. */
const shownShot = (): SceneShot | null => held?.shot ?? free?.shot() ?? cinema.director.frame.shot;
const viewNow = (): View | null => { const shot = shownShot(); return shot && viewOf(shot, ui.canvas.clientWidth, ui.canvas.clientHeight); };
/** The take whose keys show: the picked one, else the one playing. */
const takeOn = () => (picked?.kind === "take" ? picked.i : (cinema.director.frame.reel?.take ?? 0));
const handlesNow = (): Handle[] => (open && !cinema.playing ? open.edit.handles(cinema.t, takeOn(), picked?.kind === "clip" ? picked.i : null) : []);
/** Where the scene's camera is at each of a few seconds through take `i`. */
function cameraPath(i: number): Vec[] {
  if (!open) return [];
  const { list, compiled } = open.edit, from = list.takes.slice(0, i).reduce((a, t) => a + t.seconds, 0), long = list.takes[i]?.seconds ?? 0;
  return Array.from({ length: 13 }, (_, k) => vec(compiled.reel.at(from + (k / 12) * long * 0.999).from));
}
/** Puts the studio's camera where it sees the take: its path, its keys and what it looks at. */
function stepBack(cam: FreeCamera): void {
  const at = cinema.director.frame.shot;
  cam.frame([...cameraPath(takeOn()), ...(at ? [vec(at.at)] : []), ...(open?.edit.handles(cinema.t, takeOn()).map((k) => k.at) ?? [])]);
}
let drawn = "";
function drawHandles(): void {
  const v = viewNow(), out: SVGElement[] = [];
  if (v && open) {
    const dot = (p: Vec) => project(v, p), scene = cinema.director.frame.shot;
    const line = (a: Vec, b: Vec, name: string) => { const p = dot(a), q = dot(b); if (p && q) out.push(s("line", { x1: f2(p.x), y1: f2(p.y), x2: f2(q.x), y2: f2(q.y), class: name })); };
    if (free && scene) {
      out.push(s("polyline", { class: "path", points: cameraPath(takeOn()).flatMap((p) => { const q = dot(p); return q ? [`${f2(q.x)},${f2(q.y)}`] : []; }).join(" ") }));
      line(vec(scene.from), vec(scene.at), "sight");
      const cam = dot(vec(scene.from));
      if (cam) out.push(s("rect", { x: f2(cam.x - 7), y: f2(cam.y - 5), width: 14, height: 10, rx: 2, fill: "#fff", stroke: "#000" }), s("text", { x: f2(cam.x + 11), y: f2(cam.y + 18) }, "camera"));
    }
    for (const k of handlesNow()) {
      const p = dot(k.at), on = k.id === handleOn;
      if (!p) continue;
      if (on) for (const { part, tip } of arms(v, k.at)) {
        line(k.at, tip, `arm ${part}`);
        const q = dot(tip);
        if (q) out.push(s("circle", { cx: f2(q.x), cy: f2(q.y), r: 6, class: part }), s("text", { x: f2(q.x + 9), y: f2(q.y + 4) }, part));
      }
      out.push(s("circle", { cx: f2(p.x), cy: f2(p.y), r: on ? 9 : 7, class: `${k.kind}${on ? " picked" : ""}` }), s("text", { x: f2(p.x + 12), y: f2(p.y - 10) }, k.label));
    }
  }
  // Drawn again only when something moved.
  const now = out.map((el) => el.outerHTML).join("");
  if (now !== drawn) { drawn = now; ui.handles.replaceChildren(...out); }
}

/** The panels; the viewport draws every frame on its own. */
function render(): void { drawOutline(); drawInspector(); drawTimeline(); drawReadout(); }

/** The studio's own frame, timed by part: is the game's renderer or the panels the slow one? (stage_frame_report) */
const q = new QProfiler();
q.spikeMs = 33;
let last = performance.now(), lastPanels = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  q.frameStart();
  const at = open;
  if (at) {
    const f = q.time("step", () => cinema.step(dt));
    const shown = cinema.edit;
    if (shown) q.time("draw", () => at.view.draw(shown.compiled, f.t, shownShot() ?? f.shot));
    q.time("handles", drawHandles);
    // While it plays, the panels follow at 10 Hz (the playhead and the live take); held, they draw on change only.
    if (cinema.playing && now - lastPanels > 100) { lastPanels = now; q.time("panels", () => { drawTimeline(); drawReadout(); drawOutline(); }); }
  }
  q.frameEnd();
  requestAnimationFrame(frame);
}

// --- input -------------------------------------------------------------------------------------------------------

function scrubTo(ev: PointerEvent): void {
  if (!open) return;
  const box = ui.timeline.getBoundingClientRect();
  cinema.hold(snap(Math.max(0, (ev.clientX - box.left - 110 + ui.timeline.scrollLeft) / PX())));
  render();
}
ui.timeline.addEventListener("pointerdown", (ev) => {
  const clip = ev.target instanceof HTMLElement ? ev.target.dataset.clip : undefined;
  ui.timeline.setPointerCapture(ev.pointerId);
  scrubTo(ev);
  if (clip !== undefined) pickClip(Number(clip));
});
ui.timeline.addEventListener("pointermove", (ev) => { if (ui.timeline.hasPointerCapture(ev.pointerId)) scrubTo(ev); });
/** What the pointer is over in the view, in canvas pixels. */
const under = (ev: PointerEvent): { x: number; y: number; on: ReturnType<typeof grab>; view: View | null } => {
  const box = ui.handles.getBoundingClientRect(), x = ev.clientX - box.left, y = ev.clientY - box.top, view = viewNow();
  return { x, y, view, on: view && grab(view, handlesNow(), handleOn, x, y) };
};
ui.handles.addEventListener("pointerdown", (ev) => {
  const { x, y, on, view } = under(ev), shot = shownShot();
  if (held || (!on && !free)) return;
  ui.handles.setPointerCapture(ev.pointerId);
  if (!on || !view || !shot) return;
  handleOn = on.handle.id;
  held = { shot, handle: on.handle, to: drag(view, on.handle.at, on.part, x, y), moved: false };
  ui.handles.classList.add("held");
  const [kind = "", i = ""] = on.handle.id.split(".");
  if (kind === "light" || kind === "clip") picked = { kind, i: Number(i) };
  else picked = { kind: "take", i: takeOn() };
  render();
});
ui.handles.addEventListener("pointermove", (ev) => {
  if (!ui.handles.hasPointerCapture(ev.pointerId)) { ui.handles.classList.toggle("near", under(ev).on !== null); return; }
  if (!held) { if (ev.shiftKey || ev.buttons & 6) free?.slide(ev.movementX, ev.movementY, ui.canvas.clientWidth, ui.canvas.clientHeight); else free?.turn(ev.movementX, ev.movementY); return; }
  const box = ui.handles.getBoundingClientRect(), { handle } = held;
  if (!change(handle.path, handle.value(held.to(ev.clientX - box.left, ev.clientY - box.top)), held.moved).length) held.moved = true;
});
const letGo = () => { held = null; ui.handles.classList.remove("held"); };
ui.handles.addEventListener("pointerup", letGo);
ui.handles.addEventListener("pointercancel", letGo);
ui.handles.addEventListener("contextmenu", (ev) => { if (free) ev.preventDefault(); });
ui.handles.addEventListener("wheel", (ev) => { if (!free) return; ev.preventDefault(); free.zoom(Math.exp(ev.deltaY * 0.0015)); }, { passive: false });
function toggleFree(): void {
  free = free ? null : new FreeCamera();
  if (free) stepBack(free);
  ui.free.setAttribute("aria-pressed", String(free !== null));
  ui.cards.hidden = free !== null;   // the scene's titles are for its own camera
  say(free ? "Free view: drag to turn, Shift-drag to slide, scroll to zoom. Drag a dot to move it." : "Through the scene's camera");
}
ui.free.addEventListener("click", toggleFree);
/** Adds a clip at the playhead, on `on` (or the one the picked clip is on, or the first who has one). */
function addClip(on?: string, clip?: string, at = cinema.t): string[] {
  if (!open) return ["nothing open"];
  const last = picked?.kind === "clip" ? open.edit.list.clips?.[picked.i]?.on : undefined, i = open.edit.addClip(at, on ?? last, clip);
  if (typeof i !== "number") { say(i.join("; "), true); return i; }
  cinema.reload();
  say("Added a clip (unsaved)");
  pickClip(i);
  return [];
}
ui.clip.addEventListener("click", () => {
  // Who and what, when there is a choice to make: a clip a person has, or a move for anyone.
  const all = open?.edit.actors() ?? [];
  if (!all.length) { say("Nobody in this scene takes clips: its ships fly as their film says.", true); return; }
  picked = null;
  ui.inspector.replaceChildren(h("h2", { textContent: "Add a clip" }), h("p", { className: "hint", textContent: `It starts at the playhead, ${f2(cinema.t)} s.` }),
    ...all.flatMap((a) => [h("h2", { textContent: a.name }), ...[...Object.keys(a.clips), "move"].map((name) => {
      const b = h("button", { type: "button", className: "row", textContent: name });
      b.addEventListener("click", () => addClip(a.name, name));
      return b;
    })]));
});
ui.play.addEventListener("click", () => { cinema.toggle(); render(); });
ui.undo.addEventListener("click", () => { if (open?.edit.undo()) { cinema.reload(); say("Undone"); } render(); });
ui.save.addEventListener("click", () => void save());
ui.lamp.addEventListener("click", () => {
  if (!open) return;
  const i = open.edit.addLamp();
  if (typeof i === "number") { picked = { kind: "light", i }; cinema.reload(); say("Added a light (unsaved)"); } else say(i.join("; "), true);
  render();
});
ui.game.addEventListener("change", () => { fillScenes(ui.game.value); void openScene(ui.game.value, ui.scene.value); });
ui.scene.addEventListener("change", () => void openScene(ui.game.value, ui.scene.value));
window.addEventListener("keydown", (ev) => {
  const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement;
  if ((ev.metaKey || ev.ctrlKey) && ev.key === "s") { ev.preventDefault(); void save(); }
  else if ((ev.metaKey || ev.ctrlKey) && ev.key === "z" && !typing) { ev.preventDefault(); ui.undo.click(); }
  else if (ev.key === "f" && !typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey) ui.free.click();
  else if (ev.key === " " && !typing && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); ui.play.click(); }
});
window.addEventListener("beforeunload", (ev) => { if (open?.edit.dirty && !drafting) ev.preventDefault(); });
window.addEventListener("resize", () => drawTimeline());

// --- agents and the palette --------------------------------------------------------------------------------------

const host: StudioHost = {
  cinema,
  game: () => open?.game ?? null,
  scenes: () => scenes().map((s) => ({ id: s.id, about: s.about, seconds: s.seconds, ...(s.broken ? { broken: s.broken } : {}) })),
  open: (id, t) => (open ? openScene(open.game.app, id, t) : Promise.resolve("no game open")),
  draft(json, t) {
    if (!open) return ["no game open"];
    const bad = checkList(json, open.game.story);
    if (bad.length) return bad;
    const d = new Edit(open.game.app, "draft", json, open.game.story);
    drafting = true;
    picked = null;
    open = { ...open, edit: d };
    void open.view.load(d.compiled).then(() => { cinema.play(d, t); render(); });
    return [];
  },
};
const Open = obj({ app: str(130), id: opt(str(64)), t: opt(num(0, 600)) });
const AddClip = obj({ on: opt(str(64)), clip: opt(str(64)), t: opt(num(0, 600)) });
const Move = obj({ take: num(0, 60), field: str(20), at: arr(num(-1e6, 1e6), 3, { min: 3 }) });
addCommands([
  ...cinemaTools(host),
  { name: "stage_open", title: "Open a scene", group: "Studio", ask: "game/scene (fleet-commander/launch-reveal)",
    description: "Opens a game's scene in the studio (holding second t if given). Answers an error in words, or what the camera sees.",
    inputSchema: { type: "object", properties: { app: { type: "string" }, id: { type: "string" }, t: { type: "number" } }, required: ["app", "id"] },
    execute: async (a) => {
      // From the palette the one line is "game/scene", in `app`.
      const o = Open(a), [app = "", id = ""] = o.id ? [o.app, o.id] : o.app.split("/");
      return (await openScene(app, id, o.t ?? null)) ?? cinema.state();
    } },
  { name: "stage_save", title: "Save the scene", group: "Studio", keys: "Cmd+S", description: "Writes the open scene back to apps/<app>/scenes/<id>.json. Answers the path saved, or why not.", execute: () => save() },
  { name: "stage_play", title: "Play or pause", group: "Studio", keys: "Space", description: "Plays the open scene from where it holds, or holds it.", execute: () => { cinema.toggle(); render(); return cinema.state(); } },
  { name: "stage_undo", title: "Undo the last edit", group: "Studio", keys: "Cmd+Z", description: "Takes back the last edit to the open scene.", execute: () => { ui.undo.click(); return cinema.state(); } },
  { name: "stage_add_light", title: "Add a light", group: "Studio", description: "Adds a point light to the open scene's look, standing at its first cast name.", execute: () => { ui.lamp.click(); return cinema.state(); } },
  { name: "stage_clips_list", title: "Who takes clips", group: "Studio", annotations: { readOnlyHint: true },
    description: "Everyone in the open scene a clip can go on, with the clips each has and their seconds. Everyone listed can also be moved (\"move\"). `named` false: a set or prop with no cast name yet; adding a clip gives it one.",
    execute: () => open?.edit.actors() ?? [] },
  { name: "stage_add_clip", title: "Add a clip", group: "Studio",
    description: "Adds a clip to the open scene: `clip` (from stage_clips_list, or \"move\") on `on` from second `t` (default: the playhead). Answers the problems, or what the camera sees.",
    inputSchema: { type: "object", properties: { on: { type: "string" }, clip: { type: "string" }, t: { type: "number", minimum: 0 } }, additionalProperties: false },
    execute: (a) => { const { on, clip, t } = AddClip(a ?? {}); const bad = addClip(on, clip, t); return bad.length ? { problems: bad } : cinema.state(); } },
  { name: "stage_free_view", title: "Free view on or off", group: "Studio", keys: "F", description: "Stands back from the scene's camera to see its path, its keys and the lights, or goes back to looking through it.", execute: () => { ui.free.click(); return { free: free !== null }; } },
  { name: "stage_frame_report", title: "Frame times", group: "Studio", annotations: { readOnlyHint: true },
    description: "The studio's frame times by part (step, draw: the game's renderer, panels): mean, self, p95 and max over the last 256 frames, and how many frames went over 33 ms.",
    execute: () => q.report() },
  { name: "stage_move_key", title: "Move a camera key", group: "Studio", palette: false,
    description: "Moves take `take`'s point `field` (from, to, at, offset, ...) to `at` [x, y, z]. Answers the problems, or what the camera sees.",
    inputSchema: { type: "object", properties: { take: { type: "number" }, field: { type: "string" }, at: { type: "array", items: { type: "number" } } }, required: ["take", "field", "at"] },
    execute: (a) => { const { take, field, at } = Move(a); const bad = change(["takes", take, field], at); return bad.length ? { problems: bad } : cinema.state(); } },
]);
mountPalette({ placeholder: "Open, play, save, move a key…" });

/** The probe handle: `bun run probe stage --js "stage.state()"`. */
const handle = {
  state: () => cinema.state(),
  open: (app: string, id: string, t?: number) => openScene(app, id, t ?? null),
  seek: (t: number) => { cinema.hold(t); render(); return cinema.state(); },
  moveKey: (take: number, field: string, at: Vec) => change(["takes", take, field], at),
  save,
  addClip: (on?: string, clip?: string, at?: number) => addClip(on, clip, at),
  free: () => { ui.free.click(); return free !== null; },
  keys: () => open?.edit.keys() ?? [],
  /** Each handle on screen and the pixel of the page it is at, to drag from a script. */
  handles: () => { const v = viewNow(), box = ui.handles.getBoundingClientRect(); return v ? handlesNow().map((k) => { const p = project(v, k.at); return { id: k.id, at: k.at, x: p && p.x + box.left, y: p && p.y + box.top }; }) : []; },
  frames: () => q.report(),
};
Object.assign(window, { stage: handle });

// --- start -------------------------------------------------------------------------------------------------------

const query = new URLSearchParams(location.search);
void (async () => {
  await loadListing();
  const app = query.get("app") ?? listing[0]?.app, id = query.get("scene") ?? (app ? listing.find((g) => g.app === app)?.scenes[0]?.id : undefined);
  if (app && id) {
    const asked = Number(query.get("t")), t = query.has("t") && Number.isFinite(asked) ? asked : null;
    const bad = await openScene(app, id, t);
    if (bad) say(bad, true);
  }
  requestAnimationFrame(frame);
})();
