// The Stage Builder on /rooms.html (#6053): the Event Planner as a level builder. + offers New (a three step picker:
// arena, stage, sound) or Old (the orders you locked in). Then one isometric view over the builder's own 3D
// (build-view.ts, its canvas borrowed while this is up): what is set draws solid, what you are placing is a glowing
// green outline that snaps to 0.5 m and turns in 15° steps. A piece pressed is picked up with a ring round it: WASD carries
// it, Q/E turn it, and a right-click opens its menu (PIECE: the same actions as Cmd+K). Test it lays the coverage map on the floor and plays the
// walk-through's test set as heard from where you tap, and its Measure is the measurement rig (stage-measure.ts:
// a mic you drag, pink noise, RTA, transfer function, subs against tops); History rolls back to any save; Lock in freezes the build as an
// order, which opens as The Event. The model and what is kept are stage-build.ts; every change goes through the
// builder's edits (builder.ts). `window.qstage` is the harness: state() and screen(x, z).
import "./stage.css";
import { esc } from "@rustybuns/util";
import { arr, check, int, num, obj, oneOf, or, raw, str } from "@rustybuns/util/guard";
import { addCommands, type Command } from "@rustybuns/util/commands";
import type { ModelFile } from "@rustybuns/models/glb";
import { floorStats, gear, stackRows, SYSTEMS, type Row } from "@rustybuns/gear";
import * as THREE from "three";
import { Edit, edit } from "./builder.ts";
import type { BuildView } from "./build-view.ts";
import { floorMap, heatCanvas, mapAt, type FloorMap } from "./coverage.ts";
import { paStack } from "./open-air.ts";
import { arrivalSpread, PaRoom, roomRig } from "./pa-room.ts";
import { deckHeight, floorAt, inStage, STAGE_SIZE, type ModelPiece, type StagePiece, type StudioDef } from "./room.ts";
import { importModel, placedModel } from "./model-files.ts";
import { ARENA, ARENAS, arenaWords, BUILDS, crowdZone, inZone, keep, latest, lockIn, MAX_HIGH, newArena, openBuild, lineUp, readStore, rollBack, snap, square, STACK_BOXES, stacksOf, stackStart, STAGES, stageFits, stageStart, startBuild, stepBack, TURN, type Arena, type Frame, type Order, type Store } from "./stage-build.ts";
import { stageAccount } from "./stage-account.ts";
import { stageModel } from "./stage-model.ts";
import { stageMeasure, type StageMeasure } from "./stage-measure.ts";
import { playWalkSet } from "./walk-set.ts";

export type StageDeps = {
  /** The builder's 3D view and its canvas (null with no WebGL). */
  view(): BuildView | null;
  /** A fresh eqosys token (null while signed out), and when the sign-in has been read. */
  token(): string | null;
  signedIn: Promise<unknown>;
  canvas: HTMLCanvasElement;
  /** Open `def` as The Event in a new tab: its link, or why not. */
  event(def: StudioDef): { link: string } | { why: string };
  /** The Stage Builder is closing: put the room builder's view back. */
  closed(): void;
  /** Before the Stage Builder opens (the room builder lets go of the open party). */
  opening(): void;
};

/** Lucide's icons, drawn from their paths. */
const icon = (d: string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  plus: icon(`<path d="M5 12h14"/><path d="M12 5v14"/>`),
  undo: icon(`<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>`),
  history: icon(`<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>`),
  test: icon(`<path d="M11 4.7 6.9 8.4H4a1 1 0 0 0-1 1v5.2a1 1 0 0 0 1 1h2.9l4.1 3.7z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 5.6a10 10 0 0 1 0 12.8"/>`),
  lock: icon(`<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`),
  download: icon(`<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>`),
  files: icon(`<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>`),
  upload: icon(`<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>`),
  x: icon(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`),
  left: icon(`<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>`),
  right: icon(`<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>`),
  trash: icon(`<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>`),
  zoomIn: icon(`<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>`),
  zoomOut: icon(`<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>`),
  copy: icon(`<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>`),
  check: icon(`<path d="M20 6 9 17l-5-5"/>`),
  square: icon(`<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 12h18"/><path d="M12 3v18"/>`),
  move: icon(`<path d="M12 2v20"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/>`),
  measure: icon(`<path d="m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12"/><path d="M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2-2.072-.356-2.775-3.369-1.5-4.5"/><circle cx="16" cy="7" r="5"/>`),
};
const button = (act: string, words: string, glyph = "", cls = "", off = false) =>
  `<button type="button" class="sb-btn ${cls}" data-act="${act}" aria-label="${esc(words)}" title="${esc(words)}"${off ? " disabled" : ""}>${glyph}<span>${esc(words)}</span></button>`;
/** What you can do to the piece in hand: one list for its right-click menu, the bar under the view and the Cmd+K palette,
 * each running act(). `keys` are the shortcuts the page binds for them; `can` says whether it applies (`staged`: the build
 * has its stage, so there is somewhere to leave the piece). */
const PIECE: readonly { act: string; title: string; glyph: string; keys?: string; can(p: Placing, staged: boolean): boolean }[] = [
  { act: "turn-left", title: "Turn left", glyph: ICON.left, keys: "Q", can: () => true },
  { act: "turn-right", title: "Turn right", glyph: ICON.right, keys: "E", can: () => true },
  { act: "square", title: "Square it", glyph: ICON.square, keys: "F", can: () => true },
  { act: "set", title: "Set it here", glyph: ICON.check, keys: "Enter", can: () => true },
  { act: "copy", title: "Duplicate", glyph: ICON.copy, can: (p) => p.kind !== "stage" && p.index !== undefined },
  { act: "done", title: "Put it back", glyph: ICON.undo, keys: "Esc", can: (p, staged) => !!p.moving && staged },
  { act: "remove", title: "Remove", glyph: ICON.trash, keys: "Delete", can: (p) => p.kind !== "stage" && p.index !== undefined },
];
/** WASD and the arrows: which way each moves the piece on the screen. */
const NUDGE: Readonly<Record<string, [number, number]>> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
/** A key typed into a field is the field's. */
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || !!t.closest("input, textarea, select"));
const HINT = "qstage:keys-hint";
/** A piece picked up gets a ring on the floor round it, a little raised, so it reads as the one selected. */
function picked(model: THREE.Object3D, on: boolean): THREE.Object3D {
  if (!on) return model;
  const box = new THREE.Box3().setFromObject(model), r = Math.max(0.6, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.3);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + Math.max(0.08, r * 0.06), 48));
  ring.rotation.x = -Math.PI / 2; ring.position.set((box.min.x + box.max.x) / 2, 0.03, (box.min.z + box.max.z) / 2);
  return new THREE.Group().add(model, ring);
}
/** The parts of a GLB the harness counts: its meshes, and how many of their primitives draw lines (glTF modes 1 to 3). */
const GlbParts = obj({ meshes: or(arr(obj({ primitives: arr(obj({ mode: or(num(0, 6), 4) }), 100_000) }), 100_000), []) });
/** What Export offers: each file and what opens it (@rustybuns/models/glb). */
const EXPORTS: readonly { kind: ModelFile; words: string }[] = [
  { kind: "glb", words: "Blender, game engines, VR viewers. Keeps the colours." },
  { kind: "stl", words: "CAD tools such as SolidCraft or FreeCAD, in millimetres. Shape only." },
  { kind: "obj", words: "Most 3D and CAD tools, in millimetres. Shape only." },
];
const boxName = (id: string) => { const w = gear(id).what; return w[0]!.toUpperCase() + w.slice(1); };
const when = (at: number) => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const rowsOf = (def: StudioDef, i = 0): Row[] => { const st = stacksOf(def)[i]; return st ? stackRows(roomRig(def), st).map((r) => ({ ...r })) : []; };
const orderWords = (o: Order) => `${arenaWords(o.def)}${o.def.stage ? ` · stage ${o.def.stage.w} × ${o.def.stage.d}` : ""} · ${stacksOf(o.def).length} stack${stacksOf(o.def).length === 1 ? "" : "s"}`;
/** A box as an isometric drawing, for the picker's tiles. */
function isoBox(w: number, h: number, d: number): string {
  // one scale for every tile (the largest stage fills it), so a pub corner looks small beside an arena
  const C = Math.cos(Math.PI / 6), k = Math.min(110 / ((STAGE_SIZE.w[1] + STAGE_SIZE.d[1]) * C), 44 / (1.8 + (STAGE_SIZE.w[1] + STAGE_SIZE.d[1]) / 2));
  const p = (x: number, y: number, z: number) => `${(70 + (x - z - (w - d) / 2) * C * k).toFixed(1)},${(50 + ((x + z - w - d) / 2 - y) * k).toFixed(1)}`;
  const face = (...pts: string[]) => `<polygon points="${pts.join(" ")}"/>`;
  return `<svg viewBox="0 0 140 56" aria-hidden="true">${face(p(0, h, 0), p(w, h, 0), p(w, h, d), p(0, h, d))}${face(p(0, 0, d), p(w, 0, d), p(w, h, d), p(0, h, d))}${face(p(w, 0, 0), p(w, 0, d), p(w, h, d), p(w, h, 0))}</svg>`;
}

/** moving: a placed piece picked up. keyed: the keys carry it now, not the mouse. hint: show the keys (the first pick up). */
type Placing = { at: [number, number]; yaw: number; moving?: boolean; keyed?: boolean; hint?: boolean; free?: boolean } & ({ kind: "stage"; w: number; d: number } | { kind: "stack"; rows: Row[]; index?: number } | { kind: "model"; piece: Omit<ModelPiece, "at" | "yaw">; index?: number });
type Picker = { step: 0 | 1 | 2; arena: Arena; stage: { w: number; d: number }; boxes: string[] };

export function mountStage(deps: StageDeps) {
  const root = document.createElement("div");
  root.id = "stagebuild"; root.hidden = true;
  root.innerHTML = `<div class="sb-bar"></div><div class="sb-view"><div class="sb-place" hidden></div><div class="sb-test" hidden></div><div class="sb-zoom">${button("zoom-in", "Zoom in", ICON.zoomIn, "sb-icon")}${button("zoom-out", "Zoom out", ICON.zoomOut, "sb-icon")}${button("spin", "Turn the view", ICON.right, "sb-icon")}</div></div><div class="sb-status"><span class="sb-saved"></span><span class="sb-why" role="status"></span><span class="sb-counts"></span></div>`;
  const menu = document.createElement("div");
  menu.id = "sb-menu"; menu.hidden = true;
  const dialog = document.createElement("dialog");
  dialog.id = "sb-dialog";
  document.body.append(root, menu, dialog);
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T & HTMLElement>(sel)!;
  const host = q(".sb-view");

  const stored = () => { try { return localStorage.getItem(BUILDS); } catch { return null; } };
  let store: Store = readStore(stored());
  let on = false, why = "";
  let def: StudioDef | null = null;
  let placing: Placing | null = null;
  /** Where the stacks go once the stage is down (the picker's Sound step). */
  let next: Row[] | null = null;
  let redo: StudioDef[] = [];
  let picker: Picker | null = null;
  let test: { map: FloorMap; heat: HTMLCanvasElement; spot: [number, number] | null } | null = null;
  /** Test it's measurement rig (stage-measure.ts), while it is out. */
  let measure: StageMeasure | null = null;
  let sound: { ctx: AudioContext; pa: PaRoom; stop(): void } | null = null;
  /** What the outline in the view is of. */
  let outlined = "";
  /** Where the canvas goes back to. */
  let home: { parent: Node; after: Node | null; hidden: boolean } | null = null;

  // signed in, your account keeps them too (#6583)
  const account = stageAccount(location.origin, deps.token, store, localStorage);
  void deps.signedIn.then(() => account.follow(() => store)).then((got) => { if (got) arrived(got); });

  function persist() {
    account.keep(store);
    try { localStorage.setItem(BUILDS, JSON.stringify(store)); } catch { why = "this browser won't keep it: the build lasts until you reload"; }
  }

  /** What the account keeps is in: the build that is up takes its newer saves, or closes if it is gone. */
  function arrived(got: Store) {
    store = got;
    persist();
    if (!on) return;
    const b = openBuild(store);
    if (!b) return close();
    if (def && JSON.stringify(latest(b)) === JSON.stringify(def)) return;
    endTest(); placing = null; redo = []; why = ""; def = latest(b); needStage(); show();
  }

  // ---- the view ----

  function show(fresh = false) {
    const view = deps.view();
    if (!on || !def || !view) return;
    if (fresh) { view.isometric(true); outlined = ""; }
    view.crowdZone(crowdZone(def));
    // a stack or the stage picked up isn't drawn where it was
    let drawn = def;
    if (placing?.moving && placing.kind === "stage") { const { stage: _, ...rest } = def; drawn = { ...rest, spots: def.spots.filter((s) => s.id !== "dj") }; }
    if (placing?.kind === "stack" && placing.index !== undefined) {
      drawn = structuredClone(def);
      stacksOf(drawn).splice(placing.index, 1);
    }
    if (placing?.kind === "model" && placing.index !== undefined) {
      drawn = structuredClone(def);
      drawn.models?.splice(placing.index, 1);
    }
    view.show(drawn, undefined, "cutaway", test?.heat ?? null);
    ghost();
  }

  /** The edit that sets what is being placed down where its outline is. */
  function setting(p: Placing): Edit {
    if (p.kind === "stage") return { t: "stage", at: p.at, yaw: p.yaw, w: p.w, d: p.d };
    if (p.kind === "model") return p.index === undefined ? { t: "model", ...p.piece, at: p.at, yaw: p.yaw } : { t: "moveModel", index: p.index, at: p.at, yaw: p.yaw };
    return p.index === undefined ? { t: "stack", at: p.at, yaw: p.yaw, rows: p.rows } : { t: "moveStack", index: p.index, at: p.at, yaw: p.yaw };
  }

  /** What the piece in hand lines up with, and in which frame: the stage's facing and middle, or for the stage itself
   *  the arena's; the marks are the other stacks and models and that middle. */
  function lineFrame(p: Placing): { frame: Frame; marks: (readonly [number, number])[] } {
    const st = p.kind === "stage" ? undefined : def?.stage, frame: Frame = st ? { at: st.at, yaw: st.yaw } : { at: [0, 0], yaw: 0 };
    if (!def) return { frame, marks: [] };
    const stacks = stacksOf(def).filter((_, i) => !(p.kind === "stack" && p.index === i)), models = (def.models ?? []).filter((_, i) => !(p.kind === "model" && p.index === i));
    return { frame, marks: [frame.at, ...stacks.map((x) => x.at), ...models.map((x) => x.at)] };
  }
  /** The guides drawn for the piece in hand where it is now: none while Alt is held. */
  const guidesOf = (p: Placing) => { const { frame, marks } = lineFrame(p); return p.free ? [] : lineUp(p.at, marks, frame, 0).guides; };

  function ghost() {
    const view = deps.view();
    if (!view || !def) return;
    // the outline is built when what is in hand changes, and only moved after
    let key = !placing ? "" : placing.moving ? "picked " : "";
    key += !placing ? "" : placing.kind === "stage" ? `stage ${placing.w} ${placing.d}` : placing.kind === "model" ? `model ${placing.piece.key}` : `stack ${roomRig(def).id} ${JSON.stringify(placing.rows)}`;
    if (placing) {
      if (key !== outlined) view.ghost(picked(placing.kind === "stage" ? stageModel({ at: [0, 0], yaw: 0, w: placing.w, d: placing.d }) : placing.kind === "model" ? placedModel(placing.piece) : paStack({ at: [0, 0], yaw: 0, rows: placing.rows }, undefined, SYSTEMS[roomRig(def).id].stack), !!placing.moving));
      view.ghostAt(...placing.at, placing.yaw);
      view.guides(guidesOf(placing));
    } else if (measure) {
      // the measurement mic on its tripod, where it stands
      const at = measure.at();
      view.ghost(at ? measure.tripod() : null);
      if (at) view.ghostAt(at[0], at[1], 0);
    } else if (test?.spot) {
      // where you're listening from: a head on a pole
      const [x, z] = test.spot, y = floorAt(def, x, z), r = Math.max(0.25, Math.max(def.size.w, def.size.d) / 120);
      const g = new THREE.Group(), head = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8)), pole = new THREE.Mesh(new THREE.CylinderGeometry(r / 5, r / 5, 1.6, 6));
      head.position.set(x, y + 1.6 + r, z); pole.position.set(x, y + 0.8, z); g.add(head, pole);
      view.ghost(g);
    } else view.ghost(null);
    if (!placing) view.guides([]);
    outlined = key;
    bars();
  }

  // ---- the bars ----

  function bars() {
    if (!on || !def) return;
    const b = openBuild(store)!, stacks = stacksOf(def).length, crowd = crowdZone(def);
    const ready = !!def.stage && stacks > 0;
    q(".sb-bar").innerHTML = `${button("menu", "New or old", ICON.plus, "sb-plus")}<strong>${esc(arenaWords(def).replace(/^./, (c) => c.toUpperCase()))}</strong><span class="sb-gap"></span>
      ${button("undo", "Undo", ICON.undo, "", b.saves.length < 2)}${button("history", "History", ICON.history)}${button("files", "Files", ICON.files)}${button("test", "Test it", ICON.test, test ? "sb-on" : "", !ready)}${button("lock", "Lock in", ICON.lock, "sb-go", !ready)}${button("close", "Close", ICON.x, "sb-icon")}`;
    const place = q(".sb-place");
    place.hidden = !placing;
    if (placing) {
      const tried = edit(def, setting(placing)), what = placing.kind === "model" ? placing.piece.name : placing.kind;
      place.innerHTML = `<span class="${tried.ok ? "" : "sb-bad"}">${tried.ok ? `Placing the ${what} · snap 0.5 m · ${Math.round((placing.yaw * 180) / Math.PI)}°` : `Not there: ${esc(tried.why)}`}</span>
        ${button("turn-left", "Turn left", ICON.left, "sb-icon")}${button("turn-right", "Turn right", ICON.right, "sb-icon")}${button("square", "Square it", ICON.square, "sb-icon")}${button("set", "Set it", "", "sb-go", !tried.ok)}
        ${placing.kind !== "stage" && placing.index !== undefined ? button("copy", "Duplicate", ICON.copy, "sb-icon") + button("remove", "Remove", ICON.trash, "sb-icon") : ""}${def.stage ? button("done", placing.moving ? "Leave it" : "Done") : ""}
        ${placing.hint && matchMedia("(any-pointer: fine)").matches ? `<span class="sb-keys">${ICON.move}<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move, <kbd>Shift</kbd> 2 m · <kbd>Q</kbd><kbd>E</kbd> turn, <kbd>F</kbd> square · <kbd>Alt</kbd> no guides · <kbd>Enter</kbd> set · <kbd>Esc</kbd> put back · right-click for more</span>` : ""}`;
    }
    const panel = q(".sb-test");
    panel.hidden = !test || !!placing;
    panel.classList.toggle("sb-measure", !!measure);
    if (test && measure) panel.innerHTML = measure.html();
    else if (test) {
      const stats = floorStats(test.map.grid, (x, z) => !crowd || inZone(crowd.points, x, z));
      const spot = test.spot;
      panel.innerHTML = `<b>Across the ${crowd ? "crowd" : "floor"}</b><span>${stats.mean.toFixed(0)} dB average, ${stats.min.toFixed(0)} to ${stats.max.toFixed(0)} dB</span>
        ${spot ? `<b>Where you stand</b><span>${mapAt(test.map, ...spot).toFixed(0)} dB, the stacks landing ${arrivalSpread(def, ...spot).toFixed(0)} ms apart</span>${sound ? button("quiet", "Stop listening") : button("listen", "Listen here")}` : `<span>Tap the floor to listen from there.</span>`}
        ${button("measure", "Measure", ICON.measure)}`;
    }
    q(".sb-why").textContent = why;
    q(".sb-counts").textContent = `${stacks} stack${stacks === 1 ? "" : "s"}${crowd ? ` · crowd ${crowd.m2} m² · cap ${crowd.cap}` : ""}`;
    saved();
  }
  function saved() {
    const b = openBuild(store);
    if (!on || !b) return;
    const s = Math.max(0, Math.round((Date.now() - b.saves[b.saves.length - 1]!.at) / 1000));
    q(".sb-saved").textContent = `Saved ${s < 5 ? "just now" : s < 90 ? `${s} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : when(b.saves[b.saves.length - 1]!.at)}`;
  }
  setInterval(saved, 5_000);

  // ---- changes ----

  /** Anything that changes the build ends the test: its map and its sound were of the build as it was. */
  function endTest() { quiet(); measure?.stop(); measure = null; test = null; }

  function change(e: Edit, note: string): boolean {
    if (!def) return false;
    const out = edit(def, e);
    why = out.ok ? "" : out.why;
    if (out.ok) { endTest(); def = out.def; redo = []; store = keep(store, def, note, Date.now()); persist(); }
    return out.ok;
  }

  /** Set the outline down; then on to the next thing: the stacks after the stage, another stack after a stack. */
  function set() {
    const p = placing;
    if (!p) return;
    const n = p.kind === "stack" ? (p.index ?? stacksOf(def!).length) + 1 : 0;
    const note = p.kind === "stage" ? (p.moving ? "stage moved" : "stage placed") : p.kind === "model" ? `${p.piece.name} ${p.index === undefined ? "brought in" : "moved"}` : p.index === undefined ? `stack ${n} placed` : `stack ${n} moved`;
    if (!change(setting(p), note)) return bars();
    if (p.moving || p.kind === "model") placing = null;
    else if (p.kind === "stage") placing = next && !stacksOf(def!).length ? { kind: "stack", rows: next, ...facing(stackStart(def!)) } : null;
    else placing = { kind: "stack", rows: p.rows, ...facing(stackStart(def!)) };
    show();
  }
  /** Where a new stack starts, facing the way the stage does. */
  const facing = (at: [number, number]) => ({ at, yaw: def?.stage?.yaw ?? 0 });

  function undo(back = true) {
    const b = openBuild(store);
    if (!b) return;
    if (back) {
      if (b.saves.length < 2) return;
      redo.push(latest(b));
      store = stepBack(store);
    } else {
      const again = redo.pop();
      if (!again) return;
      store = keep(store, again, "redone", Date.now());
    }
    endTest(); placing = null; why = ""; def = latest(openBuild(store)!); needStage(); persist(); show();
  }

  // ---- in and out ----

  /** An arena with no stage yet (a reload, or Undo back to the start) goes on placing one: there is nothing else to do there. */
  function needStage() {
    if (!def || def.stage || placing) return;
    const a = { outdoor: !!def.outdoor, w: def.size.w, d: def.size.d };
    const { w, d } = [...STAGES].reverse().find((s) => s.w <= 10 && stageFits(a, s)) ?? STAGES[0];
    placing = { kind: "stage", w, d, at: stageStart(def, d), yaw: 0 };
  }

  function enter() {
    const b = openBuild(store);
    if (!b) return;
    const view = deps.view();
    if (!view) { alert3d(); return; }
    endTest();
    if (!on) {
      deps.opening();
      home = { parent: deps.canvas.parentNode!, after: deps.canvas.nextSibling, hidden: deps.canvas.hidden !== false };
      host.prepend(deps.canvas); deps.canvas.hidden = false;
      root.hidden = false; on = true;
      document.body.classList.add("sb-open");
    }
    def = latest(b); why = ""; redo = []; placing = null; next = null;
    needStage();
    persist(); show(true);
  }
  function alert3d() { open(`<h2>Stage Builder</h2><p>This browser can't draw the 3D view the builder needs.</p>`); }

  function close() {
    if (!on) return;
    endTest(); placing = null; on = false; root.hidden = true;
    document.body.classList.remove("sb-open");
    const view = deps.view();
    view?.isometric(false);
    if (home) { home.parent.insertBefore(deps.canvas, home.after); deps.canvas.hidden = home.hidden; }
    const { open: _, ...rest } = store; store = rest; persist();
    deps.closed();
  }

  // ---- the + menu and the dialogs ----

  function plus(at: HTMLElement) {
    if (!menu.hidden) { menu.hidden = true; return; }
    const last = !on ? store.builds[0] : undefined;
    const item = (act: string, name: string, about: string) => `<button type="button" data-act="${act}"><b>${esc(name)}</b><span>${esc(about)}</span></button>`;
    menu.classList.remove("sb-pick");
    menu.innerHTML = item("new", "New", "Start a build: arena, stage, sound") + item("old", "Old", "A past order to reuse or change")
      + (on && def?.stage ? item("another", stacksOf(def).length ? "Another stack" : "A stack", stacksOf(def).length ? "One more, like the last" : "Put one down") : "")
      + (last ? item("carry-on", "Carry on", last.name) : "");
    menu.hidden = false;
    const r = at.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`;
    menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8))}px`;
  }

  function open(html: string, cls = "") {
    menu.hidden = true;
    dialog.className = cls;
    dialog.innerHTML = `${button("shut", "Close", ICON.x, "sb-icon sb-shut")}${html}`;
    if (!dialog.open) dialog.showModal();
  }
  const shut = () => { picker = null; if (dialog.open) dialog.close(); };
  dialog.addEventListener("close", () => { picker = null; });

  const slider = (key: string, name: string, v: number, lo: number, hi: number) =>
    `<label class="sb-slider"><span>${esc(name)} · <output>${v}</output> m</span><input type="range" data-slider="${key}" min="${lo}" max="${hi}" step="1" value="${v}"><small>${lo} m</small><small>${hi} m</small></label>`;

  function pick() {
    const p = picker!;
    const steps = ["Arena", "Stage", "Sound"].map((s, i) => `<span class="${i === p.step ? "sb-on" : ""}">${s}</span>`).join("");
    const tile = (attr: string, name: string, about: string, picked: boolean, art = "", off = false) =>
      `<button type="button" class="sb-tile${picked ? " sb-on" : ""}" ${attr} aria-pressed="${picked}"${off ? " disabled" : ""}>${art}<b>${esc(name)}</b><span>${esc(about)}</span></button>`;
    let body: string;
    if (p.step === 0) {
      body = `<div class="sb-tiles">${tile(`data-outdoor="0"`, "Room", "Walls and a ceiling", !p.arena.outdoor)}${tile(`data-outdoor="1"`, "Open ground", "A field under the sky", p.arena.outdoor)}</div>
        <div class="sb-chips">${ARENAS.map((a, i) => `<button type="button" data-arena="${i}">${esc(a.name)} ${a.w} × ${a.d}</button>`).join("")}</div>
        ${slider("aw", "Arena width", p.arena.w, ARENA.w[0], ARENA.w[1])}${slider("ad", "Arena depth", p.arena.d, ARENA.d[0], ARENA.d[1])}`;
    } else if (p.step === 1) {
      body = `<div class="sb-tiles">${STAGES.map((s, i) => tile(`data-stage="${i}"`, s.name, `${s.w} × ${s.d} m`, s.w === p.stage.w && s.d === p.stage.d, isoBox(s.w, deckHeight(s), s.d), !stageFits(p.arena, s))).join("")}</div>
        ${slider("sw", "Stage width", p.stage.w, STAGE_SIZE.w[0], Math.min(STAGE_SIZE.w[1], p.arena.w - 1))}${slider("sd", "Stage depth", p.stage.d, STAGE_SIZE.d[0], Math.min(STAGE_SIZE.d[1], p.arena.d - 2))}`;
    } else {
      const full = p.boxes.length >= MAX_HIGH;
      body = `<p>Build one stack from the ground up, ${MAX_HIGH} boxes at most. You place as many of it as you like.</p>
        <ol class="sb-stack">${p.boxes.length ? p.boxes.map((id) => `<li>${esc(boxName(id))}</li>`).join("") : `<li class="sb-empty">No boxes yet</li>`}</ol>
        <div class="sb-row"><span>${p.boxes.length} of ${MAX_HIGH}</span>${button("unbox", "Take the top box off", "", "", !p.boxes.length)}</div>
        <div class="sb-tiles">${STACK_BOXES.map((id) => tile(`data-box="${id}"`, boxName(id), `${gear(id).size.h.toFixed(2)} m high`, false, "", full)).join("")}</div>`;
    }
    const keepScroll = dialog.querySelector(".sb-body")?.scrollTop ?? 0;
    open(`<div class="sb-steps">${steps}</div><div class="sb-body">${body}</div>
      <div class="sb-foot">${button("back", "Back", "", "", p.step === 0)}${p.step < 2 ? button("next", "Next", "", "sb-go") : button("place", "Place it", "", "sb-go", !p.boxes.length)}</div>`, "sb-full");
    dialog.querySelector(".sb-body")!.scrollTop = keepScroll;
  }

  /** The stage kept inside what the arena holds. */
  function fitStage(p: Picker) {
    p.stage = { w: Math.max(STAGE_SIZE.w[0], Math.min(p.stage.w, p.arena.w - 1)), d: Math.max(STAGE_SIZE.d[0], Math.min(p.stage.d, p.arena.d - 2)) };
  }

  function old() {
    const orders = store.orders;
    open(`<h2>Old: past orders</h2>${orders.length ? `<ul class="sb-list">${orders.map((o, i) => `<li><div><b>${esc(o.name)}</b><span>${esc(orderWords(o))}</span></div>
      <div class="sb-row" data-order="${i}">${button("whole", "Whole")}${button("just-stage", "Stage", "", "", !o.def.stage)}${button("just-stack", "Stack", "", "", !stacksOf(o.def).length)}${button("event", "The Event")}${button("drop", "Throw away", ICON.trash, "sb-icon")}</div></li>`).join("")}</ul>` : `<p>Nothing locked in yet. Build one with New, then Lock in.</p>`}`);
  }

  /** An order dropped back in: all of it, or its stage or stack as the outline to place (in the build you have up, else a new one on its arena). */
  function drop(o: Order, what: "whole" | "stage" | "stack") {
    shut();
    if (what === "whole") { store = startBuild(store, structuredClone(o.def), Date.now(), `from ${o.name}`.slice(0, 80)); enter(); return; }
    if (!on) { store = startBuild(store, newArena({ outdoor: !!o.def.outdoor, w: o.def.size.w, d: o.def.size.d }), Date.now()); enter(); }
    if (!def) return;
    endTest();
    why = "";
    if (what === "stage" && o.def.stage) {
      const { w, d } = o.def.stage;
      next = stacksOf(def).length ? null : rowsOf(o.def);
      placing = { kind: "stage", w, d, at: def.stage?.at ?? stageStart(def, d), yaw: def.stage?.yaw ?? 0, moving: !!def.stage };
    } else if (def.stage) placing = { kind: "stack", rows: rowsOf(o.def), ...facing(stackStart(def)) };
    // a stack alone, onto a bare arena: the stage first, then it
    else next = rowsOf(o.def);
    show();
  }

  /** Bring a model file in (#7907): read and kept by model-files.ts, then in hand to place, starting in front of the stage. */
  async function bringIn(name: string, bytes: ArrayBuffer): Promise<string> {
    if (!on || !def) return "open a build first";
    const got = await importModel(name, bytes);
    if ("why" in got) { why = got.why; bars(); return why; }
    shut(); endTest(); why = "";
    const front: [number, number] = def.stage ? stackStart(def) : [0, 0], { w, d } = def.size;
    placing = { kind: "model", piece: got.piece, at: [snap(Math.max(-w / 2, Math.min(w / 2, front[0]))), snap(Math.max(-d / 2, Math.min(d / 2, front[1] + 2)))], yaw: def.stage?.yaw ?? 0 };
    show();
    return "";
  }
  const bringFile = (file: File | undefined) => { if (file) void file.arrayBuffer().then((b) => bringIn(file.name, b)); };
  dialog.addEventListener("change", (e) => { if (e.target instanceof HTMLInputElement && e.target.type === "file") bringFile(e.target.files?.[0]); });
  deps.canvas.addEventListener("dragover", (e) => { if (on) e.preventDefault(); });
  deps.canvas.addEventListener("drop", (e) => { if (!on) return; e.preventDefault(); bringFile(e.dataTransfer?.files[0]); });

  /** The build as it stands, as a `kind` file named after it, saved unless `save` is false. */
  async function saveBuild(kind: ModelFile, save = true): Promise<{ name: string; bytes: ArrayBuffer } | null> {
    const view = deps.view(), b = openBuild(store);
    if (!view || !b) return null;
    const bytes = await view.file(kind), name = `${(b.name || "stage-build").replace(/[^\w-]+/g, "-").toLowerCase()}.${kind}`;
    if (save) await (await import("@rustybuns/models/glb")).saveModel(bytes, name, kind);
    return { name, bytes };
  }

  function history() {
    const saves = openBuild(store)!.saves;
    open(`<h2>History</h2><ul class="sb-list">${saves.map((s, i) => [s, i] as const).reverse().map(([s, i]) => `<li><div><b>${esc(s.note)}</b><span>${esc(when(s.at))}</span></div>${i === saves.length - 1 ? `<span class="sb-now">now</span>` : `<button type="button" class="sb-btn" data-roll="${i}">Back to this</button>`}</li>`).join("")}</ul>`);
  }

  function event(of: StudioDef) {
    const out = deps.event(of);
    open("link" in out ? `<h2>The Event is open</h2><p>It plays live through this PA. If no new tab came up, <a href="${esc(out.link)}" target="_blank" rel="noopener">open it here</a>.</p>` : `<h2>The Event</h2><p>${esc(out.why)}</p>`);
  }

  // ---- presses ----

  function act(what: string, el: HTMLElement) {
    if (menu.classList.contains("sb-pick")) menu.hidden = true;
    const order = store.orders[Number(el.closest<HTMLElement>("[data-order]")?.dataset.order ?? -1)];
    switch (what) {
      case "menu": plus(el); return;
      case "new": picker = { step: 0, arena: { outdoor: true, w: 60, d: 40 }, stage: { w: 10, d: 7 }, boxes: [] }; pick(); return;
      case "old": old(); return;
      case "carry-on": menu.hidden = true; store = { ...store, open: store.builds[0]!.id }; enter(); return;
      case "another": menu.hidden = true; endTest(); placing = { kind: "stack", rows: stacksOf(def!).length ? rowsOf(def!, stacksOf(def!).length - 1) : next ?? [{ box: STACK_BOXES[0]!, across: 1 }], ...facing(stackStart(def!)) }; show(); return;
      case "shut": shut(); return;
      case "back": if (picker && picker.step > 0) { picker.step--; pick(); } return;
      case "next": if (picker && picker.step < 2) { picker.step++; fitStage(picker); pick(); } return;
      case "unbox": picker?.boxes.pop(); pick(); return;
      case "place": {
        const p = picker!;
        shut();
        store = startBuild(store, newArena(p.arena), Date.now());
        enter();
        if (!def) return;
        next = p.boxes.map((box) => ({ box, across: 1 }));
        placing = { kind: "stage", ...p.stage, at: stageStart(def, p.stage.d), yaw: 0 };
        show();
        return;
      }
      case "whole": if (order) drop(order, "whole"); return;
      case "just-stage": if (order) drop(order, "stage"); return;
      case "just-stack": if (order) drop(order, "stack"); return;
      case "event": if (order) event(order.def); else event(store.orders[0]!.def); return;
      case "drop": if (order) { store = { ...store, orders: store.orders.filter((o) => o !== order) }; persist(); old(); } return;
      case "undo": undo(); return;
      case "history": history(); return;
      case "files": open(`<h2>Files</h2><p>Bring in a model made in another tool (Blender, SolidCraft, any 3D or CAD tool), or take the build out to one. You can drop a file on the view too.</p>
        <ul class="sb-list"><li><div><b>Bring in</b><span>A .glb or .gltf (metres), or an .stl or .obj from CAD (millimetres, Z up). You place it like a stack.</span></div><label class="sb-btn">${ICON.upload}<span>Choose a file</span><input type="file" accept=".glb,.gltf,.stl,.obj" hidden></label></li>
        ${EXPORTS.map((x) => `<li><div><b>${x.kind.toUpperCase()}</b><span>${esc(x.words)}</span></div>${button(`file-${x.kind}`, `Save ${x.kind.toUpperCase()}`, ICON.download)}</li>`).join("")}</ul>`); return;
      case "file-glb": case "file-stl": case "file-obj": void saveBuild(what === "file-glb" ? "glb" : what === "file-stl" ? "stl" : "obj"); shut(); return;
      case "test": {
        if (test) { endTest(); show(); return; }
        const map = floorMap(def!);
        if (!map) return;
        placing = null; test = { map, heat: heatCanvas(map.grid, map.ref), spot: null };
        show();
        return;
      }
      case "listen": if (test?.spot) listen(test.spot); return;
      case "measure": quiet(); measure = stageMeasure(def!); show(); return;
      case "m-done": measure?.stop(); measure = null; show(); return;
      case "quiet": quiet(); bars(); return;
      case "lock": open(`<h2>Lock in</h2><p>This freezes the build as it stands as an order, kept under Old.</p><label class="sb-name">Call it<input maxlength="60" value="${esc(openBuild(store)!.name)}"></label><div class="sb-foot">${button("locked", "Lock it in", ICON.lock, "sb-go")}</div>`); return;
      case "locked": {
        store = lockIn(store, dialog.querySelector("input")?.value ?? "", Date.now()); persist();
        open(`<h2>Locked in</h2><p><b>${esc(store.orders[0]!.name)}</b> is under Old. Keep changing this build, or open the order to play it live.</p><div class="sb-foot">${button("shut", "Keep changing")}${button("event", "Open as The Event", "", "sb-go")}</div>`);
        bars();
        return;
      }
      case "close": close(); return;
      case "turn-left": case "turn-right": turn(what === "turn-left" ? 1 : -1); return;
      case "square": if (placing) { placing.yaw = square(placing.yaw, placing.kind === "stage" ? 0 : def?.stage?.yaw ?? 0); ghost(); } return;
      case "copy": {
        // another like it, a metre to the side, in hand to place; the one picked up stays where it was
        const p = placing;
        if (!p || p.kind === "stage" || !def) return;
        const at: [number, number] = [snap(Math.min(def.size.w / 2, p.at[0] + 1)), p.at[1]];
        placing = p.kind === "stack" ? { kind: "stack", rows: p.rows, at, yaw: p.yaw, moving: true } : { kind: "model", piece: p.piece, at, yaw: p.yaw, moving: true };
        why = ""; show(); return;
      }
      case "set": set(); return;
      case "done": placing = null; why = ""; show(); return;
      case "remove":
        if (placing?.kind === "stack" && placing.index !== undefined && change({ t: "unstack", index: placing.index }, `stack ${placing.index + 1} removed`)) placing = null;
        else if (placing?.kind === "model" && placing.index !== undefined && change({ t: "unmodel", index: placing.index }, `${placing.piece.name} taken away`)) placing = null;
        show(); return;
      case "zoom-in": deps.view()?.orbit(0, 0, 0.8); return;
      case "zoom-out": deps.view()?.orbit(0, 0, 1.25); return;
      case "spin": deps.view()?.orbit(Math.PI / 2); return;
      default: if (measure?.act(what, el)) bars();
    }
  }
  /** The piece in hand's right-click menu, at (x, y) on the page: PIECE's actions that apply to it. */
  function pieceMenu(x: number, y: number) {
    if (!placing || !def) return;
    const p = placing, staged = !!def.stage;
    menu.classList.add("sb-pick");
    menu.innerHTML = PIECE.flatMap((a) => !a.can(p, staged) ? [] : `<button type="button" data-act="${a.act}">${a.glyph}<b>${esc(a.title)}</b>${a.keys ? `<kbd>${a.keys}</kbd>` : ""}</button>`).join("");
    menu.hidden = false;
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
  }

  /** Pick up the piece under the pointer, a stack, a model or the stage: whether there was one. */
  function pickUp(e: PointerEvent | MouseEvent): boolean {
    const view = deps.view();
    if (!view || !def) return false;
    const hit = view.hit(e), at = view.toRoom(e);
    if (hit && "model" in hit) {
      const m = def.models?.[hit.model];
      if (!m) return false;
      const { at: from, yaw, ...piece } = m;
      placing = { kind: "model", index: hit.model, piece, at: [...from], yaw, moving: true };
    } else if (hit && "stack" in hit) {
      const st = stacksOf(def)[hit.stack]!;
      placing = { kind: "stack", index: hit.stack, rows: rowsOf(def, hit.stack), at: [...st.at], yaw: st.yaw, moving: true };
    } else if (def.stage && (hit && ("stage" in hit || ("spot" in hit && hit.spot === "dj")) || (at && inStage(def.stage, ...at)))) {
      const { at: from, yaw, w, d } = def.stage satisfies StagePiece;
      placing = { kind: "stage", w, d, at: [...from], yaw, moving: true };
    } else return false;
    // the first time, the keys show under the view
    try { if (!localStorage.getItem(HINT)) { placing.hint = true; localStorage.setItem(HINT, "1"); } } catch { placing.hint = true; }
    why = "";
    show();
    return true;
  }

  /** Carry the piece in hand `steps` half metres the way (sx, sy) points on the screen, whichever way the view is turned. */
  function nudge(sx: number, sy: number, steps: number) {
    const view = deps.view();
    if (!placing || !def || !view) return;
    const [ox, oy] = view.toScreen(0, 0, 0), [xx, xy] = view.toScreen(1, 0, 0), [zx, zy] = view.toScreen(0, 0, 1);
    const ax = xx - ox, ay = xy - oy, bx = zx - ox, by = zy - oy, det = ax * by - bx * ay;
    if (!det) return;
    // the floor's x and z for that screen direction, then whole steps on each: up the screen in a turned view is a diagonal
    const fx = (sx * by - bx * sy) / det, fz = (ax * sy - sx * ay) / det, big = Math.max(Math.abs(fx), Math.abs(fz));
    const step = (f: number) => Math.abs(f / big) > 0.4 ? Math.sign(f) * 0.5 * steps : 0;
    placing.at = [snap(Math.max(-def.size.w / 2, Math.min(def.size.w / 2, placing.at[0] + step(fx)))), snap(Math.max(-def.size.d / 2, Math.min(def.size.d / 2, placing.at[1] + step(fz))))];
    placing.keyed = true; placing.free = false; why = "";
    ghost();
  }

  function turn(by: number) {
    if (!placing) return;
    const a = placing.yaw + by * TURN;
    placing.yaw = Math.atan2(Math.sin(a), Math.cos(a));
    ghost();
  }

  for (const el of [root, menu, dialog]) el.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    const d = t.dataset;
    if (d.act) act(d.act, t);
    else if (d.roll !== undefined) { shut(); endTest(); placing = null; redo = []; store = rollBack(store, Number(d.roll), Date.now()); def = latest(openBuild(store)!); needStage(); persist(); show(); }
    else if (picker) {
      if (d.outdoor !== undefined) picker.arena.outdoor = d.outdoor === "1";
      else if (d.arena !== undefined) { const { name: _, ...a } = ARENAS[Number(d.arena)]!; picker.arena = a; }
      else if (d.stage !== undefined) { const s = STAGES[Number(d.stage)]!; picker.stage = { w: s.w, d: s.d }; }
      else if (d.box && picker.boxes.length < MAX_HIGH) picker.boxes.push(d.box);
      pick();
    }
  });
  dialog.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || !t.dataset.slider || !picker) return;
    const v = Number(t.value), k = t.dataset.slider;
    if (k === "aw") picker.arena.w = v; else if (k === "ad") picker.arena.d = v; else if (k === "sw") picker.stage.w = v; else picker.stage.d = v;
    t.closest("label")!.querySelector("output")!.textContent = t.value;
    // the tiles follow without redrawing the slider under the finger
    for (const b of dialog.querySelectorAll<HTMLElement>("[data-stage]")) { const s = STAGES[Number(b.dataset.stage)]!; b.classList.toggle("sb-on", s.w === picker.stage.w && s.d === picker.stage.d); }
  });
  addEventListener("pointerdown", (e) => { if (!menu.hidden && e.target instanceof Node && !menu.contains(e.target) && !(e.target instanceof Element && e.target.closest(`[data-act="menu"], #stage-plus`))) menu.hidden = true; });

  // ---- the pointer on the floor ----

  const fingers = new Map<number, { x: number; y: number }>();
  let press: { x: number; y: number; moved: boolean } | null = null, apart = 0;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a!.x - b!.x, a!.y - b!.y); };

  function follow(e: PointerEvent) {
    const at = deps.view()?.toRoom(e);
    // the measurement mic is carried while it's pressed: drawn as it goes, measured where it's let go
    if (measure && press && at && !placing) {
      const drawn = !!measure.at();
      measure.carry(snap(at[0]), snap(at[1]));
      if (drawn) deps.view()!.ghostAt(...measure.at()!, 0); else ghost();
      return;
    }
    if (!placing || placing.keyed || !at || !def) return;
    const grid: [number, number] = [snap(Math.max(-def.size.w / 2, Math.min(def.size.w / 2, at[0]))), snap(Math.max(-def.size.d / 2, Math.min(def.size.d / 2, at[1])))];
    // within a step of another piece's line it snaps onto it; Alt held, it goes where the grid says
    const { frame, marks } = lineFrame(placing), [x, z] = e.altKey ? grid : lineUp(grid, marks, frame).at;
    if (x === placing.at[0] && z === placing.at[1] && e.altKey === !!placing.free) return;
    placing.at = [x, z]; placing.free = e.altKey; why = "";
    ghost();
  }

  deps.canvas.addEventListener("pointerdown", (e) => {
    if (!on || (e.pointerType === "mouse" && e.button !== 0)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    deps.canvas.setPointerCapture(e.pointerId);
    // a second finger makes it a pinch, not a press
    if (fingers.size > 1) { press = null; apart = spread(); return; }
    press = { x: e.clientX, y: e.clientY, moved: false };
    follow(e);
  });
  deps.canvas.addEventListener("pointermove", (e) => {
    if (!on) return;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) { const now = spread(); if (apart && now) deps.view()?.orbit(0, 0, apart / now); apart = now; return; }
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press.moved = true;
    // a mouse's outline follows it; a finger's follows while it's down
    if (e.pointerType === "mouse" || press) follow(e);
  });
  const lift = (e: PointerEvent) => {
    if (!on) return;
    fingers.delete(e.pointerId);
    const was = press; press = null;
    if (!was || e.type === "pointercancel" || !def) return;
    if (placing) { follow(e); set(); return; }
    if (measure) {
      const at = deps.view()?.toRoom(e);
      why = at ? measure.drop(snap(at[0]), snap(at[1])) : measure.drop(Infinity, Infinity);
      ghost();
      return;
    }
    if (was.moved) return;
    const at = deps.view()!.toRoom(e);
    if (test) {
      if (!at || Math.abs(at[0]) > def.size.w / 2 || Math.abs(at[1]) > def.size.d / 2) return;
      test.spot = [snap(at[0]), snap(at[1])];
      listen(test.spot);
      ghost();
      return;
    }
    // pick up what you press: a stack, a model or the stage
    pickUp(e);
  };
  // a right-click picks the piece up too, and offers what can be done to it
  deps.canvas.addEventListener("contextmenu", (e) => {
    if (!on || !def) return;
    e.preventDefault();
    if (test || measure) return;
    // a piece in hand is left out of the drawing, which shifts the hit's numbering: draw it back before looking, and
    // keep holding it if nothing else is under the pointer
    const held = placing;
    if (held?.moving) { placing = null; show(); }
    if (!placing && !pickUp(e) && held) { placing = held; show(); }
    else if (held?.hint && placing) { placing.hint = true; bars(); }
    pieceMenu(e.clientX, e.clientY);
  });
  deps.canvas.addEventListener("pointerup", lift);
  deps.canvas.addEventListener("pointercancel", lift);
  deps.canvas.addEventListener("wheel", (e) => { if (!on) return; e.preventDefault(); deps.view()?.zoomAt(Math.exp(e.deltaY * 0.001), deps.view()!.toRoom(e)); }, { passive: false });
  window.addEventListener("keydown", (e: KeyboardEvent) => {
    if (!on || dialog.open || typing(e.target)) return;
    const k = e.key.toLowerCase(), plain = !e.metaKey && !e.ctrlKey && !e.altKey, way = NUDGE[k];
    if ((e.metaKey || e.ctrlKey) && k === "z") { e.preventDefault(); undo(!e.shiftKey); }
    else if (k === "escape") { if (!menu.hidden) menu.hidden = true; else if (placing && def?.stage) { placing = null; why = ""; show(); } }
    else if (!plain || !placing) return;
    else if (way) { e.preventDefault(); menu.hidden = true; nudge(...way, e.shiftKey ? 4 : 1); }
    else if (k === "r") turn(e.shiftKey ? 1 : -1);
    else if (k === "q" || k === "e") turn(k === "q" ? 1 : -1);
    else if (k === "f") act("square", root);
    else if (k === "enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); set(); }
    else if (k === "delete" || k === "backspace") { e.preventDefault(); act("remove", root); }
  });

  // the same actions in the Cmd+K palette and for an agent, while a piece is in hand
  const can = (a: (typeof PIECE)[number]) => on && !!def && !!placing && a.can(placing, !!def.stage);
  // code mode for building: a list of the builder's own edits in one call, each checked as the room builder checks it
  const MAX_BATCH = 40;
  const Batch = obj({ edits: arr(raw, MAX_BATCH, { min: 1 }), note: or(str(60, { min: 1 }), "built by an agent") });
  const Nudge = obj({ way: oneOf(["up", "down", "left", "right"] as const), steps: or(int(1, 40), 1) });
  const WAY = { up: NUDGE.w!, down: NUDGE.s!, left: NUDGE.a!, right: NUDGE.d! };
  addCommands([
    ...PIECE.map((a): Command => ({
      group: "Stage Builder", name: `stage_${a.act.replace("-", "_")}`, title: a.title, keys: a.keys,
      description: `Stage Builder: ${a.title.toLowerCase()}, the piece picked up (press a stack, model or the stage first).`,
      get palette() { return can(a); },
      execute: () => {
        if (!can(a)) return { ok: false, why: "pick up a piece first, one this applies to" };
        act(a.act, root);
        return { ok: !why, why };
      },
    })),
    {
      group: "Stage Builder", name: "stage_build", title: "Build in one go", palette: false,
      description: `Stage Builder: make up to ${MAX_BATCH} changes to the open build in one call, in order, as one save each. An edit is the room builder's own: { t: "stage", at: [x, z], yaw, w, d } (index 1+ for another stage), { t: "stack", at, yaw, rows: [{ box, across }] }, { t: "moveStack", index, at, yaw }, { t: "aimStack", index, yaw, splay }, { t: "unstack", index }, { t: "addProp", kind, at, yaw }, { t: "mark", id, label, at, yaw } (a place people and agents go to by name with event_travel; the same id moves it), { t: "unmark", id }. Metres from the middle of the arena, yaw in radians (0 faces -z). It stops at the first edit refused and says why: { ok, done, why }.`,
      inputSchema: { type: "object", properties: { edits: { type: "array", items: { type: "object" } }, note: { type: "string" } }, required: ["edits"] },
      execute: (args) => {
        const a = check(Batch, args);
        if (!a) return { ok: false, done: 0, why: `edits is a list of 1 to ${MAX_BATCH} builder edits` };
        if (!def) return { ok: false, done: 0, why: "open a build first (stage_new or stage_carry_on)" };
        let done = 0;
        for (const item of a.edits) {
          const e = check(Edit, item);
          if (!e) return { ok: false, done, why: `edit ${done + 1} isn't a builder edit` };
          if (!change(e, a.note)) { show(); return { ok: false, done, why: `edit ${done + 1}: ${why}` }; }
          done++;
        }
        show();
        return { ok: true, done, marks: (def?.marks ?? []).map((m) => m.id) };
      },
    },
    {
      group: "Stage Builder", name: "stage_nudge", title: "Move the piece", palette: false,
      description: "Stage Builder: move the piece picked up across the screen, 0.5 m a step, as WASD does. Set it after with stage_set.",
      inputSchema: { type: "object", properties: { way: { type: "string", enum: ["up", "down", "left", "right"] }, steps: { type: "integer", minimum: 1, maximum: 40 } }, required: ["way"] },
      execute: (args) => {
        const a = check(Nudge, args);
        if (!a || !placing) return { ok: false, why: a ? "pick up a piece first" : "way is up, down, left or right" };
        nudge(...WAY[a.way], a.steps);
        return { ok: true, at: placing.at };
      },
    },
  ]);

  // every other button of the builder, in the palette whenever it would be on screen and pressable
  const ready = () => on && !!def?.stage && stacksOf(def).length > 0;
  const BUILD: { act: string; name: string; title: string; about: string; keys?: string; when: () => boolean }[] = [
    { act: "new", name: "new", title: "New build", about: "start a build: arena, stage, then a stack", when: () => true },
    { act: "old", name: "old", title: "Old builds", about: "list the orders locked in, to reuse or open", when: () => true },
    { act: "carry-on", name: "carry_on", title: "Carry on with the last build", about: "open the build last worked on", when: () => !on && !!store.builds[0] },
    { act: "another", name: "another", title: "Add a stack", about: "pick up one more stack, like the last", when: () => on && !!def?.stage },
    { act: "undo", name: "undo", title: "Undo", about: "roll back the last save", keys: "Cmd+Z", when: () => on && (openBuild(store)?.saves.length ?? 0) > 1 },
    { act: "history", name: "history", title: "History", about: "list every save, to roll back to one", when: () => on },
    { act: "files", name: "files", title: "Files: bring in a model", about: "open Files, to import a GLB, glTF, STL or OBJ", when: () => on },
    { act: "file-glb", name: "save_glb", title: "Save as GLB", about: "download the build as a GLB (Blender, VR viewers)", when: () => on },
    { act: "file-stl", name: "save_stl", title: "Save as STL", about: "download the build as an STL for CAD", when: () => on },
    { act: "file-obj", name: "save_obj", title: "Save as OBJ", about: "download the build as an OBJ for CAD", when: () => on },
    { act: "test", name: "test", title: "Test it", about: "show how loud the floor is; tap the floor to listen", when: () => ready() && !test },
    { act: "test", name: "test_end", title: "End the test", about: "hide the loudness map", when: () => on && !!test },
    { act: "listen", name: "listen", title: "Listen here", about: "play the test set as heard where you stand", when: () => !!test?.spot && !sound },
    { act: "quiet", name: "quiet", title: "Stop listening", about: "stop the test set", when: () => !!sound },
    { act: "measure", name: "measure", title: "Measure", about: "measure distances on the floor", when: () => on && !!test && !measure },
    { act: "m-done", name: "measure_done", title: "Done measuring", about: "put the tape away", when: () => !!measure },
    { act: "lock", name: "lock", title: "Lock in", about: "freeze the build as an order, kept under Old", when: ready },
    { act: "event", name: "event", title: "Open the last order as The Event", about: "play the newest order live through its PA", when: () => store.orders.length > 0 },
    { act: "zoom-in", name: "zoom_in", title: "Zoom in", about: "move the view closer", when: () => on },
    { act: "zoom-out", name: "zoom_out", title: "Zoom out", about: "move the view back", when: () => on },
    { act: "spin", name: "spin", title: "Turn the view", about: "turn the view a quarter round", when: () => on },
    { act: "close", name: "close", title: "Close the builder", about: "close the builder; the build is kept", when: () => on },
  ];
  addCommands(BUILD.map((b): Command => ({
    group: "Stage Builder", name: `stage_${b.name}`, title: b.title, keys: b.keys,
    description: `Stage Builder: ${b.about}.`,
    get palette() { return b.when(); },
    execute: () => {
      if (!b.when()) return { ok: false, why: "not now: that button is not on screen" };
      act(b.act, root);
      return { ok: !why, why };
    },
  })));

  // ---- listening ----

  /** The test set through the build's own PA, as heard at `spot` facing the stage. */
  function listen(spot: [number, number]) {
    if (!def) return;
    if (!sound) {
      const ctx = new AudioContext(), pa = new PaRoom(ctx, def, ctx.destination), set = playWalkSet(ctx, pa.input);
      sound = { ctx, pa, stop: () => { set.stop(); void ctx.close(); } };
    }
    void sound.ctx.resume();
    const [sx, sz] = def.stage?.at ?? [0, -def.size.d / 2];
    sound.pa.listen(spot[0], spot[1], Math.atan2(spot[0] - sx, spot[1] - sz));
    bars();
  }
  function quiet() { sound?.stop(); sound = null; }

  // a build left up comes back up
  if (store.open) queueMicrotask(enter);

  return {
    on: () => on,
    /** The + in the room builder's header. */
    plus,
    harness: {
      state: () => {
        const b = on ? openBuild(store) : undefined;
        return {
          on, why,
          placing: placing ? { kind: placing.kind, at: placing.at, yaw: placing.yaw, guides: guidesOf(placing).length } : null,
          build: b ? { name: b.name, saves: b.saves.map((s) => s.note), size: def!.size, outdoor: !!def!.outdoor, stage: def!.stage ?? null, stacks: stacksOf(def!).map((s) => ({ at: s.at, yaw: s.yaw, rows: s.rows })), models: (def!.models ?? []).map((m) => ({ name: m.name, at: m.at, size: m.size })) } : null,
          crowd: def && on ? crowdZone(def) : null,
          test: test ? { ref: +test.map.ref.toFixed(1), spot: test.spot, listening: !!sound, heard: sound?.pa.state() ?? null, measure: measure?.state() ?? null } : null,
          orders: store.orders.map((o) => ({ name: o.name, stacks: stacksOf(o.def).length })),
        };
      },
      /** The build as Export saves it as a GLB, without the download: its meshes and line primitives. */
      glb: async () => {
        const out = await saveBuild("glb", false);
        if (!out) return null;
        const head = new DataView(out.bytes), json = new TextDecoder().decode(new Uint8Array(out.bytes, 20, head.getUint32(12, true)));
        const parts = check(GlbParts, JSON.parse(json)), prims = parts?.meshes.flatMap((m) => m.primitives) ?? [];
        return { name: out.name, magic: new TextDecoder().decode(new Uint8Array(out.bytes, 0, 4)), meshes: parts?.meshes.length ?? 0, lines: prims.filter((p) => p.mode >= 1 && p.mode <= 3).length };
      },
      /** The build as Export saves it as an STL, without the download: its triangles and how far it reaches across, mm. */
      /** Bring a file in as Files or a drop does: why not, or "" with it in hand to place. */
      bringIn,
      stl: async () => {
        const out = await saveBuild("stl", false);
        if (!out) return null;
        const v = new DataView(out.bytes), tris = v.getUint32(80, true);
        let wide = 0;
        for (let t = 0; t < tris; t++) for (let k = 0; k < 3; k++) wide = Math.max(wide, Math.abs(v.getFloat32(84 + t * 50 + 12 + k * 12, true)));
        return { name: out.name, tris, halfWidthMm: Math.round(wide) };
      },
      /** Where on the page the floor point (x, z) is, for a press there. */
      screen: (x: number, z: number): [number, number] => {
        const r = deps.canvas.getBoundingClientRect(), [px, py] = deps.view()!.toScreen(x, 0, z);
        return [r.left + px, r.top + py];
      },
    },
  };
}
