// The story scenes' stage: what a scene's assets look like. Each asset id (assets.json) is a placeholder built from
// boxes and capsules until a GLB with its name lands in public/assets/, which then takes its place, scaled to the
// placeholder's size. The anchors say where things are (anchors.ts); this says what they are and what the cues do
// to them. It draws its own canvas, so the battle's view is left alone.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Compiled, SceneLook } from "@rustybuns/util/lab/shotlist";
import type { SceneShot } from "@rustybuns/util/director";
import { ClipPlayer } from "@rustybuns/rig/player";
import { arr, num, obj, oneOf, opt, rec, str } from "@rustybuns/util/guard";
import ASSETS from "./assets.json";
import { dressOf, personOf, wardrobe, type Slots, type Wardrobe } from "./wardrobe.ts";
import { crewIn, stand, type Dress } from "./crew.ts";
import { FACING } from "./anchors.ts";
import { clipsOf, LEAF, type StoryClip } from "./clips.ts";
import { craftGeometry, craftMaterial } from "../view/craft.ts";
import { filmFor } from "../cinema/films/index.ts";
import { WarStage } from "../cinema/stage.ts";

const SHAPES = ["bridge", "flagbridge", "hangar", "box", "figure", "table", "hands", "ring", "ghostlines", "craft", "war"] as const;
const Asset = obj({
  glb: str(200),
  placeholder: obj({ shape: oneOf(SHAPES), size: arr(num(0.01, 1000), 3, { min: 3 }), color: opt(str(7, { re: /^#[0-9a-f]{6}$/i })) }),
  /** Which side of the model sits at the anchor (default: its base). */
  origin: opt(oneOf(["base", "center"])),
  /** The axis a GLB is scaled by to match the placeholder's size (default: its longest). */
  fit: opt(oneOf(["x", "y", "z"])),
  yaw: opt(num(-7, 7)),
  look: opt(oneOf(["hologram"])),
});
type AssetSpec = ReturnType<typeof Asset>;
export const manifest = rec(Asset)(ASSETS);

const mat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.25, flatShading: true, ...o });
const lit = (color: THREE.ColorRepresentation, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
function mesh(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const out = new THREE.Mesh(geo, m);
  out.position.set(x, y, z);
  g.add(out);
  return out;
}
const box = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => mesh(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
/** The same numbers every run, so a scene's frames are the same twice. */
const spread = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** A room seen from inside: a deck, walls with lit window strips, ribs. Base at its floor's middle. */
function room(g: THREE.Group, w: number, h: number, d: number, color: string, glow: string): void {
  const wall = mat(color), deck = mat(new THREE.Color(color).multiplyScalar(0.6)), light = lit(glow);
  box(g, w, 0.2, d, deck, 0, -0.1, 0);
  for (const side of [-1, 1]) {
    box(g, 0.2, h, d, wall, (side * w) / 2, h / 2, 0);
    for (let z = -d / 2 + 2; z < d / 2; z += 4) {
      box(g, 0.5, h, 0.4, deck, side * (w / 2 - 0.2), h / 2, z);
      box(g, 0.05, 0.12, 2.4, light, side * (w / 2 - 0.12), h * 0.45, z + 2);
    }
  }
  box(g, w, h, 0.2, wall, 0, h / 2, -d / 2);
  box(g, w, h, 0.2, wall, 0, h / 2, d / 2);
  box(g, w * 0.6, h * 0.28, 0.05, lit("#04101c"), 0, h * 0.55, -d / 2 + 0.14);
  for (let i = 0; i < 40; i++) box(g, 0.04, 0.04, 0.02, light, spread(i, 1) * w * 0.28, h * 0.55 + spread(i, 2) * h * 0.12, -d / 2 + 0.18);
  for (const x of [-w * 0.18, w * 0.18]) box(g, 0.1, 0.04, d - 1, light, x, 0.01, 0);
}

/** What stands in for `id` until a GLB does, with whoever fills it dressed as the wardrobe says. */
export function placeholder(id: string, w: Wardrobe = wardrobe, slots: Slots = {}): THREE.Group | null {
  const spec = manifest[id];
  if (!spec) return null;
  const who = personOf(w, id, slots), g = build(spec, who && dressOf(w, who));
  if (spec.look === "hologram") hologram(g, spec.placeholder.color ?? "#7fd8ff");
  return g;
}

/** The files that may stand in for `id`, best first: the person's own GLB, then their uniform's mannequin. */
export function glbs(id: string, w: Wardrobe = wardrobe, slots: Slots = {}): string[] {
  const spec = manifest[id], who = personOf(w, id, slots);
  if (!spec) return [];
  return who ? [`assets/${who.id}.glb`, `assets/${who.wears}.glb`] : [spec.glb];
}

function build(spec: AssetSpec, dress?: Dress): THREE.Group {
  const g = new THREE.Group();
  const [w, h, d] = [spec.placeholder.size[0]!, spec.placeholder.size[1]!, spec.placeholder.size[2]!];
  const color = spec.placeholder.color ?? "#8a93a2", body = mat(color);
  switch (spec.placeholder.shape) {
    case "bridge": room(g, w, h, d, color, "#6fb8ff"); break;
    case "flagbridge": {
      room(g, w, h, d, color, "#c9a2ff");
      box(g, 7, 1, 6, mat("#3a3148"), 0, 0.5, -16);
      for (let i = 0; i < 3; i++) box(g, 5 - i, 0.25, 0.6, mat("#4a3f5c"), 0, 0.13 + i * 0.25, -12 - i * 0.5);
      break;
    }
    case "hangar": {
      const dark = mat(new THREE.Color(color).multiplyScalar(0.55));
      box(g, 24, 0.4, d, dark, 0, -0.2, 0);
      box(g, 24, 0.4, d, dark, 0, h - 1.8, 0);
      box(g, 24, h - 2, 0.4, dark, 0, (h - 2) / 2, -d / 2);
      for (const side of [-1, 1]) {
        box(g, 12, h + 6, d - 1, body, side * 18, (h - 2) / 2, -0.5);
        for (let z = -d / 2 + 3; z < d / 2; z += 6) box(g, 0.1, 0.2, 3, lit("#9fd8ff"), side * 11.9, 4, z);
      }
      box(g, w, 5, d - 1, body, 0, h + 0.8, -0.5);
      box(g, w * 0.5, 4, d * 1.4, dark, 0, -3, -d * 0.2);
      box(g, 14, 5, 12, dark, 0, h + 5.5, -d * 0.25);
      // The doors, slid back inside the walls until a clip brings them out (clips.ts).
      for (const [name, side] of [["doorL", -1], ["doorR", 1]] as const) {
        const leaf = box(g, 11.8, h - 2.1, 0.4, mat(new THREE.Color(color).multiplyScalar(1.25)), side * (5.9 + LEAF), (h - 2) / 2, d / 2 - 1.8);
        leaf.name = name;
        for (const y of [-0.3, 0, 0.3]) leaf.add(new THREE.Mesh(new THREE.BoxGeometry(11, 0.12, 0.5), dark).translateY(y * h));
        leaf.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, h - 3, 0.5), lit("#e8c66a")).translateX(-side * 5.6));
      }
      break;
    }
    case "box": {
      box(g, w, h, d, body, 0, h / 2, 0);
      for (let y = 1.5; y < h; y += 3) box(g, w * 0.9, 0.15, d + 0.05, lit("#e8c66a"), 0, y, 0);
      break;
    }
    case "figure": if (dress) g.add(stand(dress)); break;
    case "table": {
      mesh(g, new THREE.CylinderGeometry(w * 0.18, w * 0.3, h * 0.9, 10), mat("#273447"), 0, h * 0.45, 0);
      mesh(g, new THREE.CylinderGeometry(w / 2, w / 2, h * 0.1, 40), mat("#162333"), 0, h * 0.95, 0);
      mesh(g, new THREE.CircleGeometry(w * 0.46, 40), lit(color, 0.35), 0, h + 0.01, 0).rotation.x = -Math.PI / 2;
      for (let i = 0; i < 14; i++) mesh(g, new THREE.ConeGeometry(0.04, 0.12, 4), lit(i % 2 ? "#ffb36b" : "#9fd8ff"), spread(i, 3) * w * 0.34, h + 0.08, spread(i, 4) * w * 0.34).rotation.x = Math.PI / 2;
      break;
    }
    case "hands": {
      for (const x of [-w * 0.35, w * 0.35]) {
        box(g, w * 0.2, h * 0.5, d, body, x, 0, 0);
        box(g, w * 0.14, h * 0.5, d * 1.6, mat("#8fb4d8"), x, 0.01, -d * 1.2);
      }
      mesh(g, new THREE.ConeGeometry(0.05, 0.14, 4), lit("#ffe9a8"), 0, 0, d * 0.6);
      break;
    }
    case "ring": {
      for (const r of [0.5, 0.36]) mesh(g, new THREE.TorusGeometry(w * r, h * 0.25, 8, 48), lit(color), 0, h / 2, 0).rotation.x = Math.PI / 2;
      mesh(g, new THREE.CylinderGeometry(w * 0.45, w * 0.5, 2.2, 40, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }), 0, 1.1, 0).name = "beam";
      break;
    }
    case "craft": {
      const geo = craftGeometry("interceptor", "navy").rotateY(-Math.PI / 2);
      geo.computeBoundingBox();
      const b = geo.boundingBox!, k = d / (b.max.z - b.min.z);
      mesh(g, geo.translate(0, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k), craftMaterial("navy"));
      break;
    }
    case "ghostlines": {
      for (let i = 0; i < 3; i++) {
        const pts = [0, 1, 2, 3, 4].map((k) => new THREE.Vector3(-w / 2 + (k / 4) * w, 1.2 + h * 0.2 * i + 0.12 * spread(i, k), spread(i + 5, k) * d * 0.25 - Math.sin((k / 4) * Math.PI) * d * 0.3));
        const tube = mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.018, 6), lit(color, 0.9 - i * 0.25));
        tube.name = "ghost";
      }
      break;
    }
  }
  return g;
}

/** The GLB's bytes, or null when there is none (a dev server answers a missing file with the page itself). */
export async function glbBytes(url: string): Promise<ArrayBuffer | null> {
  const res = await fetch(url).catch(() => null);
  if (!res?.ok || res.headers.get("content-type")?.includes("text/html")) return null;
  const bytes = await res.arrayBuffer();
  return bytes.byteLength > 4 && new TextDecoder().decode(bytes.slice(0, 4)) === "glTF" ? bytes : null;
}

/** `model` scaled to the placeholder's size and set with its base (or middle) at the origin. */
function fitted(model: THREE.Object3D, spec: AssetSpec): THREE.Object3D {
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const want = new THREE.Vector3(...[0, 1, 2].map((i) => spec.placeholder.size[i]!));
  const k = spec.fit ? want[spec.fit] / (size[spec.fit] || 1) : Math.max(want.x, want.y, want.z) / (Math.max(size.x, size.y, size.z) || 1);
  model.scale.multiplyScalar(k);
  const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, spec.origin === "center" ? c.y : b.min.y, c.z));
  return model;
}

/** Light in the shape of `root`: one colour, shaded and hiding what's behind it, so a face still reads as a face. */
function hologram(root: THREE.Object3D, color: string): void {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.6, transparent: true, opacity: 0.8 });
  root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = m; });
}

/** The story's clips (clips.ts) as three.js ones, for the parts under `root`: moves are from where each was built. */
export function buildClips(root: THREE.Object3D, clips: { readonly [name: string]: StoryClip }): THREE.AnimationClip[] {
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  return Object.entries(clips).map(([name, c]) => new THREE.AnimationClip(name, c.seconds, [
    ...Object.entries(c.turns ?? {}).map(([part, keys]) => new THREE.QuaternionKeyframeTrack(`${part}.quaternion`, keys.map(([s]) => s),
      keys.flatMap(([, x, y, z]) => q.setFromEuler(e.set(THREE.MathUtils.degToRad(x), THREE.MathUtils.degToRad(y), THREE.MathUtils.degToRad(z))).toArray()))),
    ...Object.entries(c.moves ?? {}).flatMap(([part, keys]) => {
      const at = root.getObjectByName(part)?.position;
      return at ? [new THREE.VectorKeyframeTrack(`${part}.position`, keys.map(([s]) => s), keys.flatMap(([, x, y, z]) => [at.x + x, at.y + y, at.z + z]))] : [];
    }),
  ]));
}

interface Piece { root: THREE.Group; from: "glb" | "placeholder"; ready: Promise<void>; player: ClipPlayer }

/** The lights a scene with no `look` block gets (the file's `look` overrides each part it names). */
export const DEFAULT_LOOK = {
  sky: "#02040a",
  sun: { color: "#fff1dc", intensity: 1.6, from: [40, 80, 55] },
  ambient: { sky: "#b8d4ff", ground: "#1a1410", intensity: 1.3 },
} as const satisfies SceneLook;

/** The battle staged for a scene that asks for the war stage (`set.war`). */
const filmOf = (c: Compiled) => (c.list.assets?.["set.war"] ? filmFor(c.list.id) : undefined);

export class Stage {
  private filmStage: WarStage | null = null;
  /** The war stage (src/cinema), on this canvas: built the first time a film or a set piece needs it. */
  get war(): WarStage { return (this.filmStage ??= new WarStage(this.renderer)); }
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 9000);
  private pieces = new Map<string, Piece>();
  /** Who fills each slot in the scene now loading or playing. */
  private slots: Slots = {};
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // The lights, set from the scene's `look` (DEFAULT_LOOK where it says nothing) on every draw.
  private sky = new THREE.Color();
  private ambient = new THREE.HemisphereLight();
  private sun = new THREE.DirectionalLight();
  private lamps: THREE.PointLight[] = [];

  constructor(private canvas: HTMLCanvasElement, private base: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.scene.background = this.sky;
    this.scene.add(this.ambient, this.sun);
    const stars = new Float32Array(2400 * 3);
    for (let i = 0; i < 2400; i++) {
      const v = new THREE.Vector3(spread(i, 7), spread(i, 8), spread(i, 9)).normalize().multiplyScalar(4000);
      stars.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    this.scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: "#cfe0ff", size: 1.6, sizeAttenuation: false })));
  }

  private piece(id: string): Piece | null {
    // One piece per asset and who fills it: a slot filled by someone else is a new figure.
    const key = this.key(id), had = this.pieces.get(key), spec = manifest[id];
    if (had || !spec) return had ?? null;
    const root = new THREE.Group();
    root.add(placeholder(id, wardrobe, this.slots)!);
    root.visible = false;
    this.scene.add(root);
    const clips = clipsOf(id) ?? {};
    const made: Piece = { root, from: "placeholder", ready: Promise.resolve(), player: new ClipPlayer(root, buildClips(root, clips)) };
    made.ready = (async () => {
      let bytes: ArrayBuffer | null = null;
      for (const file of glbs(id, wardrobe, this.slots)) if ((bytes = await glbBytes(this.base + file))) break;
      if (!bytes) return;
      const gltf = await this.loader.parseAsync(bytes, this.base + "assets/");
      if (spec.look === "hologram") hologram(gltf.scene, spec.placeholder.color ?? "#7fd8ff");
      root.clear();
      root.add(fitted(gltf.scene, spec));
      made.from = "glb";
      made.player = new ClipPlayer(gltf.scene, gltf.animations);
      const lacks = Object.keys(clips).filter((c) => !made.player.names.includes(c));
      if (lacks.length) console.warn(`story asset ${id}: its GLB has no animation ${lacks.join(", ")}`);
    })().catch((e: unknown) => console.warn(`story asset ${id}: ${e instanceof Error ? e.message : String(e)}`));
    this.pieces.set(key, made);
    return made;
  }

  private key(id: string): string { return `${id} ${personOf(wardrobe, id, this.slots)?.id ?? ""}`; }

  /** Every asset `c` lists, built, with its GLB loaded where there is one. */
  async load(c: Compiled, slots: Slots = {}): Promise<void> {
    this.slots = slots;
    const film = filmOf(c);
    if (film) return this.war.load(c.list.id, film);
    await Promise.all(Object.keys(c.list.assets ?? {}).map((id) => this.piece(id)?.ready));
  }
  /** What each of `c`'s assets is drawn from. */
  from(c: Compiled): { [id: string]: string } {
    return Object.fromEntries(Object.keys(c.list.assets ?? {}).map((id) => [id, this.pieces.get(this.key(id))?.from ?? "none"]));
  }

  draw(c: Compiled, t: number, shot: SceneShot | null): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (filmOf(c)) {
      // How fast the camera is going, within one take: a cut is not a move.
      // Only when it looks through the scene's own camera: a studio's free view isn't on that path.
      const own = c.reel.at(t).from, through = shot !== null && Math.hypot(shot.from.x - own.x, shot.from.y - own.y, shot.from.z - own.z) < 1e-3;
      const ago = 1 / 30, at = c.list.takes.reduce((s, k) => (s + k.seconds <= t ? s + k.seconds : s), 0);
      return this.war.play(c.world(t), shot, w, h, through && t - ago > at ? { shot: c.reel.at(t - ago), ago } : null);
    }
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.light(c, t);
    for (const p of this.pieces.values()) p.root.visible = false;
    for (const [id, anchor] of Object.entries(c.list.assets ?? {})) {
      const p = this.piece(id);
      if (p) this.place(id, p, c, anchor, t);
    }
    if (shot) {
      this.camera.position.set(shot.from.x, shot.from.y, shot.from.z);
      this.camera.lookAt(shot.at.x, shot.at.y, shot.at.z);
      if (shot.roll) this.camera.rotateZ(shot.roll);
      // A tall screen keeps what a 16:9 one sees across.
      const lens = shot.fov ?? 45;
      this.camera.fov = this.camera.aspect < 1.3 ? (Math.atan(Math.tan((lens * Math.PI) / 360) * (1.3 / this.camera.aspect)) * 360) / Math.PI : lens;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  /** The scene's lights at second `t`: its `look`, DEFAULT_LOOK for each part it leaves out. A lamp follows its point. */
  private light(c: Compiled, t: number): void {
    const look = c.list.look, d = DEFAULT_LOOK;
    this.sky.set(look?.sky ?? d.sky);
    const sun = look?.sun ?? d.sun;
    this.sun.color.set(sun.color ?? d.sun.color);
    this.sun.intensity = sun.intensity;
    const [sx, sy, sz] = sun.from;
    this.sun.position.set(sx, sy, sz);
    const amb = look?.ambient ?? d.ambient;
    this.ambient.color.set(amb.sky ?? d.ambient.sky);
    this.ambient.groundColor.set(amb.ground ?? d.ambient.ground);
    this.ambient.intensity = amb.intensity;
    const fog = look?.fog;
    if (!fog) this.scene.fog = null;
    else if (this.scene.fog instanceof THREE.Fog) { this.scene.fog.color.set(fog.color); this.scene.fog.near = fog.near; this.scene.fog.far = fog.far; }
    else this.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
    // Tone mapping only when the scene asks for an exposure: switching it recompiles every material.
    const tone = look?.exposure === undefined ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    if (this.renderer.toneMapping !== tone) this.renderer.toneMapping = tone;
    this.renderer.toneMappingExposure = look?.exposure ?? 1;
    const want = look?.lights ?? [];
    while (this.lamps.length < want.length) { const l = new THREE.PointLight(); this.lamps.push(l); this.scene.add(l); }
    this.lamps.forEach((l, i) => {
      const g = want[i];
      l.visible = g !== undefined;
      if (!g) return;
      const at = c.point(g.at, t);
      l.position.set(at.x, at.y, at.z);
      l.color.set(g.color);
      l.intensity = g.intensity;
      l.distance = g.range ?? 0;
    });
  }

  /** One asset at second `t`, with what the cues do to it. Everything is set afresh, so any second can be asked for. */
  private place(id: string, { root, player }: Piece, c: Compiled, anchor: string, t: number): void {
    const spec = manifest[id]!, at = c.where(anchor, t);
    const has = (...cues: string[]) => c.scene.cues.some(([, cue]) => cues.includes(cue));
    const fired = (...cues: string[]) => c.scene.cues.some(([when, cue]) => cues.includes(cue) && when <= t);
    /** True once one of `cues` has fired, or from the start when the scene cues none of them. */
    const after = (...cues: string[]) => !has(...cues) || fired(...cues);
    root.visible = true;
    root.position.set(at.x, at.y, at.z);
    root.scale.setScalar(1);
    root.rotation.set(0, spec.yaw ?? 0, 0);
    // Crew are posed afresh below; anything else goes back to how it was built before its clips.
    player.rest();
    switch (spec.placeholder.shape) {
      case "figure": {
        // Whoever has walked somewhere faces the way they went; a hologram forms as the ring opens.
        const start = c.where(anchor, 0), dx = at.x - start.x, dz = at.z - start.z;
        root.rotation.y = Math.hypot(dx, dz) > 0.3 ? Math.atan2(dx, dz) : (FACING[anchor] ?? spec.yaw ?? 0);
        crewIn(root)?.at((s) => c.where(anchor, s), t);
        if (spec.look === "hologram") { root.visible = after("hail.open"); if (has("hail.open")) root.scale.set(1, Math.max(0.02, Math.min(1, c.since("hail.open", t) / 0.7)), 1); }
        break;
      }
      case "ring": {
        const on = fired("hail.open");
        root.traverse((o) => { if (o.name === "beam") o.visible = on; });
        if (on) root.scale.setScalar(1 + 0.04 * Math.sin(c.since("hail.open", t) * 6));
        break;
      }
      case "ghostlines": {
        let i = 0;
        root.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || o.name !== "ghost") return;
          const k = fired("ghost.replay") ? Math.min(1, Math.max(0, (c.since("ghost.replay", t) - i * 2.4) / 3.5)) : 0;
          o.geometry.setDrawRange(0, Math.floor((k * (o.geometry.index?.count ?? 0)) / 36) * 36);
          i++;
        });
        break;
      }
    }
    root.rotation.y += c.turned(anchor, t);
    player.apply(c.playing(anchor, t));
  }
}
