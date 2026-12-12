// The open scene, as the studio edits it: the file's JSON (fields in their order, so a save diffs cleanly), what it
// reads as (a shot list, compiled against the game's anchors), the timeline's tracks and the edits made since the
// last save. No DOM and no three.js: the journey test drives the same object the page does.
//
// An edit names a path in the file and a new value. It is kept only if the file still reads and plays in the game;
// otherwise it is refused with the problem, and the scene stays as it was.
import { Bad } from "@rustybuns/util/guard";
import { compile, problems, shotList, type Compiled, type SceneStage, type ShotList, type ShotTake } from "@rustybuns/util/lab/shotlist";
import { evaluate, region, snap, type Lane, type Project } from "@rustybuns/util/lab/timeline";
import { asJson, formatScene, type Json } from "./format.ts";

export type Path = readonly (string | number)[];
export type Vec = [number, number, number];

/** `doc` with `value` at `path` (a new object along the path; the rest shared). `undefined` removes the field. */
export function setAt(doc: Json, path: Path, value: Json | undefined): Json {
  const [head, ...rest] = path;
  if (head === undefined) return value ?? null;
  if (typeof head === "number") {
    const list = Array.isArray(doc) ? [...doc] : [];
    if (value === undefined && !rest.length) list.splice(head, 1);
    else list[head] = setAt(list[head] ?? null, rest, value);
    return list;
  }
  const map: { [key: string]: Json } = doc !== null && typeof doc === "object" && !Array.isArray(doc) ? { ...doc } : {};
  if (value === undefined && !rest.length) delete map[head];
  else map[head] = setAt(map[head] ?? null, rest, value);
  return map;
}

/** The value at `path`, or undefined. */
export function getAt(doc: Json, path: Path): Json | undefined {
  let at: Json | undefined = doc;
  for (const k of path) {
    if (at === null || typeof at !== "object") return undefined;
    at = Array.isArray(at) ? (typeof k === "number" ? at[k] : undefined) : typeof k === "string" ? at[k] : undefined;
  }
  return at;
}

const isVec = (v: Json | undefined): v is Vec => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number");

/** A camera key: a take's point written as [x, y, z] (a cast name moves with its anchor, so it isn't one). */
export interface Key { take: number; field: string; at: Vec; path: Path }

/** The point fields of each kind of take that a key can be. */
const KEY_FIELDS: Record<ShotTake["shot"], readonly string[]> = {
  dolly: ["from", "to", "look", "lookTo"], still: ["from", "at"], track: ["offset"], truck: ["subject", "vista"], crane: ["subject", "vista"],
  orbit: ["focus"], dollyZoom: ["focus"], overShoulder: ["subject", "look"], push: ["subject"],
};

export class Edit {
  doc: Json;
  list: ShotList;
  compiled: Compiled;
  private saved: string;
  private undos: Json[] = [];

  constructor(readonly app: string, readonly id: string, file: unknown, readonly stage: SceneStage) {
    this.doc = asJson(file);
    this.list = shotList(this.doc);
    this.compiled = compile(this.doc, stage.resolve);
    this.saved = this.text();
  }

  /** The file as it would be saved. */
  text(): string { return formatScene(this.doc); }
  get dirty(): boolean { return this.text() !== this.saved; }
  /** The server wrote it: this is the clean state now. */
  markSaved(): void { this.saved = this.text(); }

  /** Sets `path` to `value`. The problems that refused it, or [] when it took. */
  set(path: Path, value: Json | undefined): string[] {
    const next = setAt(this.doc, path, value);
    const found = problems(next, this.stage);
    if (found.length) return found;
    let compiled: Compiled;
    try { compiled = compile(next, this.stage.resolve); } catch (e) { if (e instanceof Bad) return [e.message]; throw e; }
    this.undos.push(this.doc);
    this.doc = next;
    this.list = shotList(next);
    this.compiled = compiled;
    return [];
  }
  undo(): boolean {
    const was = this.undos.pop();
    if (was === undefined) return false;
    this.doc = was;
    this.list = shotList(was);
    this.compiled = compile(was, this.stage.resolve);
    return true;
  }

  /** Every camera key in the scene, take by take. */
  keys(): Key[] {
    return this.list.takes.flatMap((t, take) => KEY_FIELDS[t.shot].flatMap((field) => {
      const path = ["takes", take, field] as const, at = getAt(this.doc, path);
      return isVec(at) ? [{ take, field, at, path }] : [];
    }));
  }
  /** Moves a key to `at`. */
  moveKey(k: Pick<Key, "path">, at: Vec): string[] { return this.set(k.path, at); }

  /** Adds a lamp at `at` (or the first cast name) and answers its index, or the problems. */
  addLamp(at: Json = Object.keys(this.list.cast)[0] ?? [0, 2, 0]): number | string[] {
    const lights = this.list.look?.lights ?? [];
    const taken = new Set(lights.map((l) => l.name));
    let n = lights.length + 1;
    while (taken.has(`lamp-${n}`)) n++;
    const bad = this.set(["look", "lights", lights.length], { name: `lamp-${n}`, at, color: "#ffd8a0", intensity: 40 });
    return bad.length ? bad : lights.length;
  }

  /** The timeline's tracks, as a timeline project: the camera, one lane per cast member (its anchor), the lights, the
   *  lines and cards, and the cues. A region's `clip` says what it is. */
  tracks(): Project {
    const l = this.list, lane = (id: string, name: string, regions: Lane["regions"]): Lane => ({ id, name, mask: "full", mute: false, solo: false, regions });
    let from = 0;
    const camera = l.takes.map((t, i) => { const r = region(t.shot, from, 0, t.seconds, `take.${i}`); from += t.seconds; return r; });
    const actors = Object.entries(l.cast).map(([who, anchor]) => lane(`cast.${who}`, who, [region(anchor, 0, 0, l.seconds, `cast.${who}`)]));
    const lights = (l.look?.lights ?? []).map((g, i) => region(g.name, 0, 0, l.seconds, `light.${i}`));
    const said = (l.events ?? []).flatMap((e, i) =>
      "line" in e ? [region(e.line.who ? `${e.line.who}: ${e.line.text}` : e.line.text, e.at, 0, e.seconds ?? 2.5, `event.${i}`)]
      : "card" in e ? [region(`Card: ${e.card.text}`, e.at, 0, e.seconds ?? 3, `event.${i}`)] : []);
    const cues = (l.events ?? []).flatMap((e, i) =>
      "cue" in e ? [region(e.cue, e.at, 0, 0.25, `event.${i}`)] : "look" in e ? [region(e.look, e.at, 0, e.seconds ?? 0.4, `event.${i}`)] : []);
    return { lanes: [lane("camera", "Camera", camera), ...actors, lane("lights", "Lights", lights), lane("said", "Lines", said), lane("cues", "Cues", cues)] };
  }

  /** What is live at second `t` (on a 30 Hz tick), by region id: the take playing, the line said, cues firing. */
  live(t: number): Set<string> {
    // Each track on its own: stacked, the camera's full-weight lane would leave the others no room.
    const at = snap(this.clamp(t));
    return new Set(this.tracks().lanes.flatMap((lane) => evaluate({ lanes: [lane] }, at).map((h) => h.region.id)));
  }
  clamp(t: number): number { return Math.min(Math.max(0, t), this.list.seconds); }
}
