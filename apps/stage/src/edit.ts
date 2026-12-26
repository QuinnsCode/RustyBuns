// The open scene, as the studio edits it: the file's JSON (fields in their order, so a save diffs cleanly), what it
// reads as (a shot list, compiled against the game's anchors), the timeline's tracks and the edits made since the
// last save. No DOM and no three.js: the journey test drives the same object the page does.
//
// An edit names a path in the file and a new value. It is kept only if the file still reads and plays in the game;
// otherwise it is refused with the problem, and the scene stays as it was.
import { Bad } from "@rustybuns/util/guard";
import { clipsFor, compile, problems, shotList, type ClipSpec, type Compiled, type Point, type SceneStage, type ShotList, type ShotTake } from "@rustybuns/util/lab/shotlist";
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

/** A camera key: a take's point written as [x, y, z], or its [x, y, z] off a cast member (`on`). A bare cast name moves
 *  with its anchor, so it isn't one. */
export interface Key { take: number; field: string; at: Vec; path: Path; on?: Point }

/** A point that can be dragged in the viewport: `at` is where it is in the scene now, `value` what the file says at
 *  `path` once it is at another place. */
export interface Handle { id: string; label: string; kind: "key" | "light" | "move"; at: Vec; path: Path; value(at: Vec): Json }

/** Who a clip can go on: a cast name, or an asset nobody has named yet (adding the clip names it). */
export interface Actor { name: string; anchor: string; named: boolean; clips: { [clip: string]: ClipSpec } }

const cm = (n: number) => Math.round(n * 100) / 100;
const cms = (v: Vec): Vec => [cm(v[0]), cm(v[1]), cm(v[2])];
const less = (a: Vec, b: Vec): Vec => cms([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);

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

  /** Sets `path` to `value`. The problems that refused it, or [] when it took. `joined` makes it part of the edit
   *  before it: a drag is one undo. */
  set(path: Path, value: Json | undefined, joined = false): string[] { return this.become(setAt(this.doc, path, value), joined); }
  private become(next: Json, joined = false): string[] {
    const found = problems(next, this.stage);
    if (found.length) return found;
    let compiled: Compiled;
    try { compiled = compile(next, this.stage.resolve); } catch (e) { if (e instanceof Bad) return [e.message]; throw e; }
    if (!joined) this.undos.push(this.doc);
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
    return this.list.takes.flatMap((t, take) => KEY_FIELDS[t.shot].flatMap((field): Key[] => {
      const path = ["takes", take, field] as const, at = getAt(this.doc, path);
      if (isVec(at)) return [t.shot === "track" ? { take, field, at, path, on: t.subject } : { take, field, at, path }];
      const on = getAt(this.doc, [...path, "on"]), offset = getAt(this.doc, [...path, "offset"]);
      return typeof on === "string" && isVec(offset) ? [{ take, field, at: offset, path: [...path, "offset"], on }] : [];
    }));
  }

  /** What can be dragged at second `t`: take `take`'s keys, every light, and where clip `clip` moves someone to. */
  handles(t: number, take: number, clip: number | null = null): Handle[] {
    const c = this.compiled, where = (p: Point, s: number): Vec => { const a = c.point(p, s); return [a.x, a.y, a.z]; };
    const start = this.list.takes.slice(0, take).reduce((a, k) => a + k.seconds, 0), tk = this.list.takes[take];
    const now = Math.min(Math.max(t, start), start + (tk?.seconds ?? 0)), behind = tk?.shot === "track" ? (tk.lag ?? 0.2) : 0;
    const off = (id: string, label: string, kind: Handle["kind"], base: Vec, v: Vec, path: Path): Handle =>
      ({ id, label, kind, path, at: [base[0] + v[0], base[1] + v[1], base[2] + v[2]], value: (to) => less(to, base) });
    const keys = this.keys().filter((k) => k.take === take).map((k) =>
      off(`key.${k.take}.${k.field}`, k.field, "key", k.on === undefined ? [0, 0, 0] : where(k.on, Math.max(0, now - behind)), k.at, k.path));
    const lights = (this.list.look?.lights ?? []).map((g, i): Handle => {
      const on = typeof g.at === "string" ? g.at : Array.isArray(g.at) ? null : g.at.on;
      // One on a cast member stays on it: a drag changes how far off it stands.
      return { id: `light.${i}`, label: g.name, kind: "light", at: where(g.at, t), path: ["look", "lights", i, "at"], value: (to) => (on === null ? cms(to) : { on, offset: less(to, where(on, t)) }) };
    });
    const m = clip === null ? undefined : this.list.clips?.[clip];
    const end = clip !== null && m && "move" in m ? [off(`clip.${clip}`, `${m.on} ends here`, "move", where(m.on, m.at), [...m.move], ["clips", clip, "move"])] : [];
    return [...keys, ...lights, ...end];
  }

  /** Everyone a clip can go on: the cast first, then assets with no cast name. */
  actors(): Actor[] {
    const l = this.list, out: Actor[] = [];
    for (const [name, anchor] of Object.entries(l.cast)) { const clips = clipsFor(l, name, this.stage); if (clips) out.push({ name, anchor, named: true, clips }); }
    for (const [id, anchor] of Object.entries(l.assets ?? {})) {
      const name = id.split(".").at(-1) ?? id, clips = this.stage.clips?.(id);
      if (clips && !Object.values(l.cast).includes(anchor) && !out.some((a) => a.name === name) && !Object.hasOwn(l.cast, name)) out.push({ name, anchor, named: false, clips });
    }
    return out;
  }
  /** Adds clip `clip` to `on` from second `at`, and answers its index, or the problems. "move" slides them. With no
   *  `on`, the first who has a clip; with no `clip`, their first. */
  addClip(at: number, on?: string, clip?: string): number | string[] {
    const all = this.actors(), has = (a: Actor) => Object.keys(a.clips).length > 0;
    const who = on === undefined ? (all.find(has) ?? all[0]) : all.find((a) => a.name === on);
    if (!who) return [on === undefined ? "nobody in this scene takes clips" : `"${on}" takes no clips here (${all.map((a) => a.name).join(", ") || "nobody does"})`];
    const name = clip ?? Object.keys(who.clips)[0] ?? "move", spec = Object.hasOwn(who.clips, name) ? who.clips[name] : undefined;
    const from = Math.min(cm(at), cm(this.list.seconds - 0.01)), i = this.list.clips?.length ?? 0;
    const made: Json = name === "move" ? { on: who.name, move: [0, 0, 1], at: from, seconds: 2, curve: "settle" }
      : { on: who.name, clip: name, at: from, seconds: spec?.seconds ?? 1, ...(spec?.mask ? { mask: spec.mask } : {}), ...(spec?.fade ? { fadeIn: spec.fade, fadeOut: spec.fade } : {}), ...(spec?.hold ? { hold: true } : {}) };
    const bad = this.become(setAt(who.named ? this.doc : setAt(this.doc, ["cast", who.name], who.anchor), ["clips", i], made));
    return bad.length ? bad : i;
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

  /** The timeline's tracks, as a timeline project: the camera, one lane per cast member (its clips, or its anchor when it
   *  has none), the lights, the lines and cards, and the cues. A region's `clip` says what it is. */
  tracks(): Project {
    const l = this.list, lane = (id: string, name: string, regions: Lane["regions"]): Lane => ({ id, name, mask: "full", mute: false, solo: false, regions });
    let from = 0;
    const camera = l.takes.map((t, i) => { const r = region(t.shot, from, 0, t.seconds, `take.${i}`); from += t.seconds; return r; });
    // A clip runs on the world's clock, so in a slow take it takes longer to see through.
    const clips = (l.clips ?? []).map((k, i) => ({ on: k.on, region: region("clip" in k ? k.clip : "move", k.at, 0, this.compiled.after(k.at, k.seconds) - k.at, `clip.${i}`) }));
    const actors = Object.entries(l.cast).map(([who, anchor]) => {
      const own = clips.filter((k) => k.on === who).map((k) => k.region);
      return lane(`cast.${who}`, who, own.length ? own : [region(anchor, 0, 0, l.seconds, `cast.${who}`)]);
    });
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
