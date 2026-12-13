// Stage: a game's scene in one window. Open a scene, scrub it on the timeline, move a camera key or a light in the
// inspector and watch the game's own renderer redraw it, then save: the edit is a change to the scene's JSON file.
//
//   ?app=fleet-commander&scene=launch-reveal&t=6    opens that scene holding second 6
//
// window.stage (state, open, seek, moveKey, save) is the probe handle; the scene tools are commands (agent.ts).
import { createElement, Lightbulb, Pause, Play, Save, Undo2, type IconNode } from "lucide";
import { addCommands } from "@rustybuns/util/commands";
import { arr, num, obj, opt, str } from "@rustybuns/util/guard";
import { getJson, readJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { QProfiler } from "@rustybuns/util/lab/profiler";
import { regionEnd, snap } from "@rustybuns/util/lab/timeline";
import { problems as checkList, type SceneLamp } from "@rustybuns/util/lab/shotlist";
import { cinemaTools, type StudioHost } from "./agent.ts";
import { Cinema, sayTake } from "./cinema.ts";
import { Edit, getAt, type Path, type Vec } from "./edit.ts";
import type { Json } from "./format.ts";
import { game, type Game, type GameStage } from "./games.ts";
import "../../fm-daw/src/brand.css";
import "./style.css";

const Listing = arr(obj({ app: str(64), scenes: arr(obj({ id: str(64), about: str(400), seconds: num(0, 600), order: num(0, 1e9), broken: opt(str(2000)) }), 500) }), 200);
const Saved = obj({ saved: opt(str(300)), bytes: opt(num(0, 1e9)), problems: opt(arr(str(2000), 200)) });
type Scenes = ReturnType<typeof Listing>[number]["scenes"];

const $ = <T extends HTMLElement>(sel: string, kind: new () => T): T => {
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
  outline: $("#outline", HTMLElement), inspector: $("#inspector", HTMLElement), canvas: $("#view", HTMLCanvasElement),
  line: $("#line", HTMLElement), cards: $("#cards", HTMLElement), readout: $("#readout", HTMLElement),
  timeline: $("#timeline", HTMLElement), status: $("#status", HTMLElement),
};
ui.play.prepend(icon(Play));
ui.undo.prepend(icon(Undo2));
ui.save.prepend(icon(Save));
ui.lamp.prepend(icon(Lightbulb));

const cinema = new Cinema();
let listing: ReturnType<typeof Listing> = [];
let open: { game: Game; view: GameStage; edit: Edit } | null = null;
let drafting = false;
/** What the inspector shows: a take, a light, the scene's look, or nothing. */
let picked: { kind: "take" | "light"; i: number } | { kind: "look" } | null = null;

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
function change(path: Path, value: Json | undefined): string[] {
  if (!open) return ["nothing open"];
  const bad = open.edit.set(path, value);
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
  ui.outline.replaceChildren(
    h("h2", { textContent: "Takes" }), ...takes,
    h("h2", { textContent: "Look" }), item("Sky, sun and fog", { kind: "look" }, true, () => { picked = { kind: "look" }; render(); }), ...lights,
    h("h2", { textContent: "Cast" }), ...Object.entries(l.cast).map(([k, a]) => h("p", { className: "cast", textContent: `${k} = ${a}` })),
  );
}

function drawInspector(): void {
  if (!open || !picked) { ui.inspector.replaceChildren(h("p", { className: "hint", textContent: "Pick a take or a light to edit it." })); return; }
  const e = open.edit, l = e.list;
  if (picked.kind === "take") {
    const i = picked.i, t = l.takes[i];
    if (!t) { picked = null; return drawInspector(); }
    const keys = e.keys().filter((k) => k.take === i);
    ui.inspector.replaceChildren(
      h("h2", { textContent: `Take ${i + 1}: ${t.shot}` }), h("p", { className: "says", textContent: sayTake(t, l.cast) }),
      ...keys.map((k) => vecInputs(k.field, k.at, (v) => change(k.path, v))),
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
    if (shown) q.time("draw", () => at.view.draw(shown.compiled, f.t, f.shot));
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
ui.timeline.addEventListener("pointerdown", (ev) => { ui.timeline.setPointerCapture(ev.pointerId); scrubTo(ev); });
ui.timeline.addEventListener("pointermove", (ev) => { if (ui.timeline.hasPointerCapture(ev.pointerId)) scrubTo(ev); });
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
    open = { ...open, edit: d };
    void open.view.load(d.compiled).then(() => { cinema.play(d, t); render(); });
    return [];
  },
};
const Open = obj({ app: str(130), id: opt(str(64)), t: opt(num(0, 600)) });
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
  keys: () => open?.edit.keys() ?? [],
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
