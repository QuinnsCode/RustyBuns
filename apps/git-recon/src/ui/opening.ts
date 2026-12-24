// The opening film's pictures (src/sim/opening.ts has the clock and the words): one paper set, built once, holding the
// tower of code, the country of folders, the transport and its crew. Every shot is posed from the film's second alone,
// so `?scene=opening&t=31` holds any frame. The last shot is the level: you land in it and the camera becomes yours.
import * as THREE from "three";
import { clamp01, easeOut, lerp, mulberry32, span } from "@rustybuns/util";
import type { Frame } from "@rustybuns/util/director";
import type { Quality } from "@rustybuns/util/quality";
import { AT, shotAt, type ShotId } from "../sim/opening.ts";
import type { RepoSnapshot } from "../sim/codemap.ts";
import type { Game } from "../sim/game.ts";
import { play, type Voice } from "./audio.ts";
import { buildFigure, createCrowd, inked, OUTLINE, pose, setHead, type Figure, type Pose } from "./figure.ts";
import { buildHead } from "./heads.ts";
import { DAY, daylight, glaze, paint, shadeFeet } from "./light.ts";
import { canopyOf, codePrint, INK, ORANGE, PAPER, TEXT_TILE, type Look } from "./scene.ts";

type P = readonly [x: number, y: number, z: number];
/** A camera key: when, where from, what at, and the lens. */
type Key = readonly [t: number, from: P, at: P, fov: number];
const mix = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** One move through every key without stopping at any: still at the ends, passing through the rest at speed. */
function rail(keys: readonly Key[]) {
  const flat = keys.map(([, f, a, v]) => [...f, ...a, v]), ts = keys.map((k) => k[0]);
  const slope = (i: number, c: number) => i <= 0 || i >= keys.length - 1 ? 0 : (flat[i + 1]![c]! - flat[i - 1]![c]!) / (ts[i + 1]! - ts[i - 1]!);
  return (t: number): Key => {
    let i = 0;
    while (i < keys.length - 2 && t > ts[i + 1]!) i++;
    const d = ts[i + 1]! - ts[i]!, u = clamp01((t - ts[i]!) / d), u2 = u * u, u3 = u2 * u;
    const v = flat[i]!.map((a, c) => (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * d * slope(i, c) + (3 * u2 - 2 * u3) * flat[i + 1]![c]! + (u3 - u2) * d * slope(i + 1, c));
    return [t, [v[0]!, v[1]!, v[2]!], [v[3]!, v[4]!, v[5]!], v[6]!];
  };
}

/* ---------------- acting: a pose, then joints turned over it, all from the clock ---------------- */

type Joint = "tumble" | "spine" | "head" | "armL" | "armR" | "elbowL" | "elbowR" | "legL" | "legR" | "kneeL" | "kneeR";
type Turns = Partial<Record<Joint, readonly [x: number, z?: number, y?: number]>>;
const want = new THREE.Quaternion(), angles = new THREE.Euler();
/** Turns joints toward where the acting wants them, `k` of the way, over whatever the figure was doing. */
function turn(f: Figure, to: Turns, k = 1) {
  if (k <= 0) return;
  for (const [n, [x, z = 0, y = 0]] of Object.entries(to) as [Joint, readonly [number, number?, number?]][]) f.joints[n]!.quaternion.slerp(want.setFromEuler(angles.set(x, y, z)), Math.min(1, k));
}
/** Puts a figure in one of the game's poses at second `t`; `walked` metres sets its stride. */
function strike(f: Figure, p: Pose, t: number, speed = 0, walked = 0) {
  f.clock = t, f.stride = walked * 1.9;
  pose(f, { pose: p, speed, dt: 0, roll: 0, pitch: 0 });
}
const SIT: Turns = { legL: [1.5, -0.12], legR: [1.5, 0.12], kneeL: [-1.5], kneeR: [-1.5], armL: [0.75, -0.12], armR: [0.75, 0.12], elbowL: [0.65], elbowR: [0.65] };
const REST: Turns = { armL: [0.05, -0.12], armR: [0.05, 0.12], elbowL: [0.2], elbowR: [0.2] };
/** A knock that rings and dies away: 0 before `at`, then swinging. */
const ring = (t: number, at: number, hz: number, die: number) => t < at ? 0 : Math.sin((t - at) * hz * Math.PI * 2) * Math.exp(-(t - at) * die);

/* ---------------- the tower ---------------- */

/** A line of code is a slab: this high, and this many make the tower (58 metres). */
const LINE = 0.92, LINES = 64, DEEP = 7, LEFT = -6, TOP = LINE * LINES;
/** Lines typed by second `t`: one at a time, then faster than anyone should. */
const typedBy = (t: number) => LINES * clamp01((t - AT.commit) / 3.1) ** 2.3;
/** The tab with the file's name lands on the tower. */
const SLAM = 8.7;

function buildTower(text: RepoSnapshot["text"], paper: THREE.Material, edge: THREE.LineBasicMaterial) {
  const root = new THREE.Group();
  const src = (text ?? []).flatMap((f) => f.lines).filter((l) => l.trim().length > 6);
  // The lines printed on one sheet, two columns of 32; the strip right of each is blank, for the slabs' other sides.
  const c = document.createElement("canvas"), g = c.getContext("2d")!, rowH = 64, colW = 1024, ink = 832;
  c.width = c.height = 2048;
  g.fillStyle = "#fff", g.fillRect(0, 0, 2048, 2048);
  g.textBaseline = "middle", g.font = "600 42px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace, tex.anisotropy = 8;
  const print = new THREE.MeshLambertMaterial({ map: tex });
  const rows = Array.from({ length: LINES }, (_, i) => {
    const raw = src[(i * 7) % Math.max(1, src.length)] ?? "git push --force origin main", tab = Math.min(6, raw.length - raw.trimStart().length), say = raw.trim().slice(0, 30);
    const col = i >> 5, y = (i & 31) * rowH, wide = Math.max(4.2, (say.length + 1.5) * 0.37);
    g.fillStyle = say.startsWith("//") || say.startsWith("#") ? "#e8590c" : "#1f1f1f";
    g.fillText(say, col * colW + 14, y + rowH / 2 + 2, ink - 20);
    const geo = new THREE.BoxGeometry(1, LINE, DEEP).translate(0.5, 0, 0);
    geo.clearGroups();
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute, u0 = (col * colW) / 2048, v1 = 1 - y / 2048, v0 = v1 - rowH / 2048, blank = u0 + (ink + 90) / 2048;
    for (let k = 0; k < 24; k++) uv.setXY(k, k >= 16 && k < 20 ? u0 + 0.001 : blank, k < 16 || k >= 20 ? (v0 + v1) / 2 : k < 18 ? v1 - 0.001 : v0 + 0.001);
    const slab = new THREE.Mesh(geo, print);
    slab.castShadow = slab.receiveShadow = true;
    slab.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    slab.position.set(LEFT + tab * 0.4, LINE * (i + 0.5), 0);
    root.add(slab);
    return { slab, uv, wide, u0, u1: u0 + (wide / 12) * (ink / 2048), done: -1 };
  });
  // The tab: hinged on the roof, swung over the edge and down the front.
  const sign = document.createElement("canvas"), s = sign.getContext("2d")!;
  sign.width = 1024, sign.height = 256;
  s.fillStyle = "#e8590c", s.fillRect(0, 0, 1024, 256);
  s.fillStyle = "#fff", s.font = "800 104px ui-monospace, SFMono-Regular, Menlo, monospace", s.textAlign = "center", s.textBaseline = "middle", s.fillText("launch_codes.txt", 512, 136, 960);
  const face = new THREE.CanvasTexture(sign);
  face.colorSpace = THREE.SRGBColorSpace, face.anisotropy = 8;
  const hinge = new THREE.Group(), plain = new THREE.MeshLambertMaterial({ color: ORANGE }), front = new THREE.MeshLambertMaterial({ map: face });
  const board = new THREE.Mesh(new THREE.BoxGeometry(15, 3.75, 0.45), [plain, plain, plain, plain, front, plain]);
  board.position.y = -2.1, board.castShadow = true;
  board.add(new THREE.LineSegments(new THREE.EdgesGeometry(board.geometry), edge));
  for (const x of [-5, 5]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.6), paper);
    arm.position.set(x, 0, 0), arm.add(new THREE.LineSegments(new THREE.EdgesGeometry(arm.geometry), edge)), hinge.add(arm);
  }
  hinge.add(board), hinge.position.set(-0.5, TOP + 0.2, DEEP / 2 + 0.35), root.add(hinge);

  /** The tower as it stands at second `t`; answers where the typing is. */
  function at(t: number): { x: number; y: number } {
    const n = typedBy(t);
    let x = LEFT, y = 0;
    rows.forEach((r, i) => {
      const k = clamp01(n - i);
      r.slab.visible = k > 0;
      if (k > 0 && k < 1) x = r.slab.position.x + r.wide * k, y = LINE * i;
      if (k === r.done) return;
      r.done = k;
      r.slab.scale.x = Math.max(0.001, r.wide * k);
      const u = lerp(r.u0, r.u1, k);
      r.uv.setX(17, u), r.uv.setX(19, u), r.uv.needsUpdate = true;
    });
    if (n >= LINES) x = LEFT + 6, y = TOP;
    // Typed too fast to follow, the cursor just shivers up the edge of the page.
    const fast = span(t, 6.6, 7.4);
    x = lerp(x, LEFT + 9 + Math.sin(t * 31) * 0.8, n > 0 && n < LINES ? fast : 0);
    hinge.visible = t > SLAM - 0.75;
    const fall = clamp01((t - (SLAM - 0.7)) / 0.7) ** 2.2;
    hinge.rotation.x = t < SLAM ? -2.9 * (1 - fall) : -Math.abs(ring(t, SLAM, 1.5, 2.6)) * 0.42;
    root.rotation.x = ring(t, SLAM, 1.9, 2.2) * 0.012;
    return { x, y };
  }
  return { root, at, materials: [paper, print, edge, plain, front] };
}

/* ---------------- the set ---------------- */

/** The transport: how fast it flies, the lines of code it hops, and its floor over the ground. */
const SPEED = 34, HOP = 26, FLY = 4.4;
const wallAt = (i: number) => ({ z: 100 - i * HOP, h: [2.2, 3.6, 1.4, 4.4, 2.6, 3.9, 1.8][i % 7]!, x: [-9, -4, -13, -1, -7, -11, -3][i % 7]! });
const WALLS = 14;
function flight(s: number) {
  const z = 124 - SPEED * s;
  const y = (q: number) => { let h = 0; for (let i = -1; i < WALLS + 2; i++) { const w = wallAt((i + 14) % 14); h += w.h * Math.exp(-(((q - (100 - i * HOP)) / 9) ** 2)); } return FLY + h; };
  return { z, y: y(z), pitch: -0.1 + (y(z - 1.5) - y(z + 1.5)) / 3 * 0.55 };
}
/** Where it hovers to let you out, and where you fall: beside the tower's face. */
const HOVER: P = [17, 60, 24];

/** The second (of `stop`) the boot lands, and of `fall`: the first cord, the second, and the canopy opening. */
const KICK = 2.45, CORD1 = 1.35, CORD2 = 4.0, OPEN = 4.35;
/** Your height through the fall, `s` seconds in: slow motion, then the canopy. */
const fallY = (s: number) => 51 - 4.6 * Math.min(s, OPEN) - (s > OPEN ? 2.1 * (s - OPEN) + 1.25 * (1 - Math.exp(-(s - OPEN) * 2)) : 0);

export interface OpeningSet {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  /** Poses the set for second `t` and points the camera. */
  draw(t: number, camera: THREE.PerspectiveCamera): void;
  /** Hands the tower to the level: far off past its edge, the way you face, so it is there when you stand up and stays. */
  lend(world: THREE.Scene, spawn: { x: number; z: number; yaw: number }): void;
  /** Takes it back, for the film. */
  reclaim(): void;
  /** The dust you land in, `s` seconds after (the level's, once the tower is lent). */
  touch(at: P, s: number): void;
  /** Lets go of the set (not the tower, once it is lent). */
  strike(): void;
}

export function buildOpening(map: Parameters<typeof codePrint>[0], text: RepoSnapshot["text"], you: Look, quality: Quality = "high"): OpeningSet {
  const scene = new THREE.Scene(), fog = new THREE.Fog(PAPER, 70, 420), r = mulberry32(11);
  scene.background = new THREE.Color(PAPER), scene.fog = fog;
  const { hemi, sun } = daylight(scene, quality);
  sun.shadow.normalBias = 0.03;
  const lampLight = new THREE.PointLight(0xffa262, 0, 9, 1.3);
  scene.add(lampLight);
  /** Points the sun, and the ground its shadows cover, at a place. */
  function lit(at: P, reach: number) {
    const c = sun.shadow.camera;
    sun.target.position.set(...at), sun.position.set(at[0] - 60, at[1] + 120, at[2] + 55);
    if (c.right === reach) return;
    c.left = c.bottom = -reach, c.right = c.top = reach, c.far = 400, c.updateProjectionMatrix();
  }
  const paper = paint(0xeeece8), orange = paint(ORANGE), ink = paint(INK), edge = new THREE.LineBasicMaterial({ color: INK });
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, edged = true) => solid(new THREE.BoxGeometry(w, h, d), mat, x, y, z, edged);
  function solid(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, edged = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z), m.castShadow = m.receiveShadow = true;
    if (edged) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edge));
    return m;
  }

  // The page: blank paper first, and the code printed on it once somebody has pushed.
  const page = new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), blank = new THREE.Mesh(page, new THREE.MeshLambertMaterial({ color: PAPER }));
  const printTex = codePrint(map, text, quality);
  printTex.repeat.setScalar(1200 / TEXT_TILE);
  const print = new THREE.MeshLambertMaterial({ map: printTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const printed = new THREE.Mesh(page, print);
  blank.receiveShadow = printed.receiveShadow = true, printed.position.y = 0.01;
  scene.add(blank, printed);

  const tower = buildTower(text, paper, edge);
  scene.add(tower.root);
  // The cursor, as tall as a door, and the "1" of the first line in the margin beside it.
  const cursor = inked(new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.5, 0.5).translate(0, 1.25, 0), new THREE.MeshBasicMaterial({ color: ORANGE })));
  cursor.castShadow = true, scene.add(cursor);
  const margin = document.createElement("canvas"), mg = margin.getContext("2d")!;
  margin.width = margin.height = 128, mg.font = "400 110px ui-monospace, Menlo, monospace", mg.fillStyle = "#b5b5b5", mg.textAlign = "center", mg.textBaseline = "middle", mg.fillText("1", 64, 70);
  const one = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(margin), transparent: true, depthWrite: false }));
  one.position.set(LEFT - 1.5, 0.02, DEEP / 2 + 0.1), scene.add(one);

  // The country of folders: paper until it hears, then orange, each with a hop, outward from the tower.
  const COUNT = 1300, tabbed = new THREE.Shape([[-3.5, 0], [3.5, 0], [3.5, 0.84], [0.2, 0.84], [-0.3, 1], [-3.5, 1]].map(([x, y]) => new THREE.Vector2(x, y)));
  const folderGeo = new THREE.ExtrudeGeometry(tabbed, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.75);
  const folders = new THREE.InstancedMesh(folderGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), COUNT), folderInk = new THREE.InstancedMesh(folderGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), COUNT);
  folders.castShadow = folders.receiveShadow = true, folders.frustumCulled = folderInk.frustumCulled = false;
  scene.add(folders, folderInk);
  /** The guards' own folder tops, where the pull back ends, and the camera behind them. */
  const LOOKOUT: P = [36, 9, 176], country: { x: number; z: number; h: number; yaw: number; far: number }[] = [];
  for (let i = 0; country.length < COUNT && i < 14000; i++) {
    const a = r() * Math.PI * 2, d = 24 + Math.sqrt(r()) * 330, x = Math.cos(a) * d, z = Math.sin(a) * d;
    // Kept clear: the lens's way back, and the ground the lookout stands on.
    if ((z > 0 && Math.abs(x - 8 - z * 0.15) < 9 + z * 0.02) || Math.hypot(x - LOOKOUT[0], z - LOOKOUT[2] - 4) < 26 || (Math.abs(x) < 26 && Math.abs(z) < 34)) continue;
    if (country.some((c) => Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 4)) continue;
    country.push({ x, z, h: 3 + r() ** 2 * 11, yaw: (r() - 0.5) * 0.3, far: Math.hypot(x, z) });
  }
  for (let i = 0; i < 5; i++) country.push({ x: LOOKOUT[0] - 15 + i * 7.4, z: LOOKOUT[2] + (i % 2) * 0.6, h: LOOKOUT[1] / 0.84 - 0.2 + (i % 2) * 0.35, yaw: 0, far: 172 + i });
  // The dark round every folder's foot and the tower's, on the bare page and on the printed one.
  const feet = [blank.material, print].map((m) => shadeFeet(m, [...country.map((c) => ({ x: c.x, z: c.z, w: 7, d: 1.5, h: c.h })), { x: 0, z: 0, w: -2 * LEFT, d: DEEP, h: TOP }], 760, quality));
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), at3 = new THREE.Vector3(), size3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color(), WHITE = new THREE.Color(PAPER), HOT = new THREE.Color(ORANGE);
  /** Seconds since folder `far` metres out heard, at film second `t`. */
  const heard = (far: number, t: number) => t - AT.noticed - 0.5 - far / 95;
  let countryAt = NaN;
  function drawCountry(t: number) {
    if (t === countryAt) return;
    countryAt = t;
    const n = Math.min(COUNT, country.length);
    for (let i = 0; i < n; i++) {
      const c = country.at(-1 - i)!, k = heard(c.far, t), hop = k > 0 && k < 0.5 ? Math.sin((k / 0.5) * Math.PI) : 0;
      m4.compose(at3.set(c.x, 0, c.z), q4.setFromAxisAngle(up, c.yaw), size3.set(1, c.h * (1 + hop * 0.12), 1)), folders.setMatrixAt(i, m4);
      // The ink: the same folder a hair bigger, drawn inside out. Its height is stretched, so the line is measured in metres.
      m4.compose(at3.set(c.x, -0.05, c.z), q4, size3.set(1.03, c.h * (1 + hop * 0.12) + 0.14, 1.13)), folderInk.setMatrixAt(i, m4);
      folders.setColorAt(i, tint.lerpColors(WHITE, HOT, span(k, 0, 0.18)));
    }
    folders.count = folderInk.count = n;
    folders.instanceMatrix.needsUpdate = folderInk.instanceMatrix.needsUpdate = true;
    if (folders.instanceColor) folders.instanceColor.needsUpdate = true;
  }

  // The lines of code the transport has to hop, each indented differently.
  const walls = new THREE.Group(), said = (text ?? []).flatMap((f) => f.lines).filter((l) => /^(import|const|if|return|export|for)\b/.test(l.trim()));
  for (let i = 0; i < WALLS; i++) {
    const w = wallAt(i), len = 17 + (i % 3) * 5, c = document.createElement("canvas"), g = c.getContext("2d")!, say = said[(i * 5 + 2) % Math.max(1, said.length)] ?? "git push --force";
    c.width = 1024, c.height = Math.round((1024 * w.h) / len);
    g.fillStyle = "#fff", g.fillRect(0, 0, c.width, c.height), g.fillStyle = i % 3 ? "#1f1f1f" : "#e8590c", g.textBaseline = "middle";
    g.font = `700 ${Math.round(c.height * 0.62)}px ui-monospace, SFMono-Regular, Menlo, monospace`, g.fillText(say.trim(), 24, c.height * 0.54);
    const face = new THREE.CanvasTexture(c);
    face.colorSpace = THREE.SRGBColorSpace, face.anisotropy = 8;
    const print = new THREE.MeshLambertMaterial({ map: face });
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, w.h, 1.2), [paper, paper, paper, paper, print, print]);
    m.position.set(w.x + len / 2 - 5, w.h / 2, w.z), m.castShadow = m.receiveShadow = true, m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edge)), walls.add(m);
  }
  scene.add(walls);

  /* the crowd: orange guards on the lookout, the crew in black */
  const crowd = createCrowd();
  scene.add(crowd.root);
  const gogglesGeo = new THREE.SphereGeometry(0.245, 20, 6, -Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.36, 0.5);
  function figure(color: number, look: Look | null, build: Look["build"] = "average", parent: THREE.Object3D = scene) {
    const f = buildFigure(color, 0.22, look?.build ?? build);
    f.joints.hand!.clear();
    if (look) setHead(f, buildHead(look.head, f.root.userData.mat, f.head.userData.size));
    else {
      // A ball doesn't say where it's looking; goggles do.
      const band = new THREE.Mesh(gogglesGeo, color === INK ? orange : ink), k = f.head.userData.size as number;
      band.scale.setScalar(k), band.position.y = 0.05 * k, f.joints.head!.add(band);
    }
    parent.add(f.root), crowd.add(f);
    return f;
  }
  const builds = ["average", "thick", "lank"] as const;
  const guards = Array.from({ length: 11 }, (_, i) => {
    const f = figure(ORANGE, null, builds[(i * 2) % 3]!), x = LOOKOUT[0] - 13.5 + i * 2.45 + r() * 0.8, at = Math.round((x - LOOKOUT[0] + 15) / 7.4), odd = at % 2, tab = x - (LOOKOUT[0] - 15 + at * 7.4) < -0.05 ? 1 : 0.84;
    f.root.position.set(x, (LOOKOUT[1] / 0.84 - 0.2 + odd * 0.35) * tab, LOOKOUT[2] + odd * 0.6 + (r() - 0.5) * 0.5);
    return { f, idle: (i % 2 ? 1 : -1) * (1.3 + r() * 1.4), hears: i === 7 ? 3.9 : 2.2 + i * 0.1 + r() * 0.15 };
  });

  /* the transport: a paper hull with a door in its right side, a bench along its left */
  const craft = new THREE.Group(), LONG = 6, HALF = 1.25, ROOF = 2.15;
  craft.rotation.order = "YXZ", scene.add(craft);
  craft.add(box(HALF * 2, 0.12, LONG, paper, 0, -0.06, 0), box(HALF * 2, 0.14, LONG, paper, 0, ROOF + 0.07, 0));
  // Left wall: a band under the windows, one over, and the posts between.
  craft.add(box(0.1, 1.05, LONG, paper, -HALF, 0.525, 0), box(0.1, 0.45, LONG, paper, -HALF, ROOF - 0.225, 0));
  for (const z of [-2.75, -1, 1, 2.75]) craft.add(box(0.1, 0.65, 0.5, paper, -HALF, 1.375, z));
  // Right side: wall fore and aft of the door, and a canvas flap tied back beside it.
  const DOOR = 1.5;
  for (const s of [-1, 1]) craft.add(box(0.1, ROOF, LONG / 2 - DOOR, paper, HALF, ROOF / 2, s * (DOOR + (LONG / 2 - DOOR) / 2)), box(HALF * 2, ROOF, 0.1, paper, 0, ROOF / 2, s * LONG / 2));
  for (const z of [-2.2, -0.75, 0.75, 2.2]) craft.add(box(HALF * 2, 0.1, 0.12, ink, 0, ROOF - 0.05, z, false), box(0.08, ROOF, 0.12, ink, -HALF + 0.09, ROOF / 2, z, false));
  craft.add(box(0.5, 0.08, LONG - 0.6, orange, -0.82, 0.46, 0), box(0.06, 0.42, LONG - 0.7, ink, -0.62, 0.22, 0, false));
  craft.add(box(HALF * 2 + 0.06, 0.16, LONG + 0.04, orange, 0, -0.2, 0));
  const nose = inked(new THREE.Mesh(new THREE.SphereGeometry(1.28, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), paper));
  nose.scale.set(1, 0.92, 1.3), nose.position.set(0, 0.98, -LONG / 2 - 0.04), nose.castShadow = true;
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.36).rotateX(-1.05), glaze());
  glass.position.copy(nose.position), glass.scale.copy(nose.scale);
  craft.add(nose, glass);
  craft.add(solid(new THREE.CylinderGeometry(0.2, 0.75, 5.2, 14).rotateX(Math.PI / 2), paper, 0, 1.35, LONG / 2 + 2.5), box(0.12, 1.7, 0.9, orange, 0, 2.1, LONG / 2 + 5), box(2.6, 0.08, 0.6, paper, 0, 1.5, LONG / 2 + 4.6));
  for (const s of [-1, 1]) {
    craft.add(solid(new THREE.CylinderGeometry(0.07, 0.07, 5, 8).rotateX(Math.PI / 2), ink, s * 1.35, -0.85, -0.2, false));
    for (const z of [-1.5, 1.3]) craft.add(box(0.08, 0.75, 0.08, ink, s * 1.25, -0.5, z, false));
  }
  const rotor = new THREE.Group(), tail = new THREE.Group();
  rotor.position.set(0, ROOF + 0.75, 0), rotor.add(box(0.5, 0.5, 0.9, paper, 0, -0.4, 0));
  for (const a of [0, Math.PI / 2]) { const b = box(11, 0.05, 0.36, ink, 0, 0, 0, false); b.rotation.y = a, rotor.add(b); }
  const blur = new THREE.Mesh(new THREE.CircleGeometry(5.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  rotor.add(blur);
  tail.position.set(0.2, 2.3, LONG / 2 + 5), tail.add(box(0.04, 1.6, 0.16, ink, 0, 0, 0, false)), craft.add(rotor, tail);
  craft.add(box(0.5, 0.06, 1, ink, HALF + 0.27, -0.06, 0.35, false));
  // The lamp on its flex, and the canvas flap hung at the back edge of the door.
  const flex = new THREE.Group(), lampShade = solid(new THREE.ConeGeometry(0.17, 0.16, 16, 1, true), ink, 0, -0.42, 0, false), bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffb070 }));
  flex.position.set(0.1, ROOF - 0.05, 0), bulb.position.y = -0.5, flex.add(box(0.015, 0.42, 0.015, ink, 0, -0.21, 0, false), lampShade, bulb), craft.add(flex);
  const canvasGeo = new THREE.PlaneGeometry(0.62, 1.5, 5, 9), canvasMat = new THREE.MeshLambertMaterial({ color: 0xd8c9a3, side: THREE.DoubleSide }), flap = new THREE.Mesh(canvasGeo, canvasMat), flat = Float32Array.from(canvasGeo.getAttribute("position").array);
  flap.castShadow = true, scene.add(flap);
  /** The canvas: hung by its top edge at the door, or by one corner in your fist, blown about `wild` much. */
  function ripple(t: number, wild: number) {
    const p = canvasGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = flat[i * 3]!, down = 0.75 - flat[i * 3 + 1]!;
      p.setXYZ(i, x * (1 - wild * 0.3 * down), -down, Math.sin(down * 5 - t * 13 + x * 3) * down * (0.05 + wild * 0.16));
    }
    p.needsUpdate = true, canvasGeo.computeVertexNormals();
  }

  // The crew: three of the squad and you, on the end of the bench, a parachute on each back. Yours is the paper bag.
  const seats = [-1.75, -0.62, 0.5, 1.68];
  const crew = seats.map((z, i) => {
    const hero = i === 3, f = figure(INK, hero ? you : null, builds[(i + 1) % 3]!, craft);
    const pack = box(0.4, 0.5, 0.2, hero ? new THREE.MeshLambertMaterial({ color: 0xc89b62 }) : paper, 0, 0.32, 0.29);
    pack.add(box(0.42, 0.06, 0.215, hero ? ink : orange, 0, 0.06, 0, false)), f.joints.spine!.add(pack);
    return { f, z, pack };
  });
  const hero = crew[3]!, boot = crew[1]!;
  for (const n of ["kneeL", "kneeR"] as const) boot.f.joints[n]!.add(box(0.19, 0.2, 0.19, orange, 0, -0.32, 0), box(0.19, 0.11, 0.31, orange, 0, -0.45, -0.06));
  const pilot = figure(INK, null, "average", craft);
  pilot.root.scale.setScalar(0.8);

  // Your canopy, the same one the game opens, and the cord that comes off in your hand.
  const chute = canopyOf(hero.f.dims, { paper: new THREE.MeshLambertMaterial({ color: PAPER, side: THREE.DoubleSide }), orange, edge });
  scene.add(chute);
  const cord = new THREE.Group(), pull = solid(new THREE.TorusGeometry(0.075, 0.02, 8, 16), orange, 0, 0, 0, false);
  cord.add(pull, box(0.012, 0.32, 0.012, ink, 0, -0.22, 0, false)), scene.add(cord);

  // Scraps of the page, kicked up by the rotor and fallen past; and puffs where something lands.
  const SCRAPS = 170, scraps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.24), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), SCRAPS), scrapSeed = Array.from({ length: SCRAPS * 4 }, () => r());
  const PUFFS = 70, puffGeo = new THREE.IcosahedronGeometry(1, 2), puffs = new THREE.InstancedMesh(puffGeo, new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), PUFFS), puffInk = new THREE.InstancedMesh(puffGeo, OUTLINE, PUFFS);
  scraps.frustumCulled = puffs.frustumCulled = puffInk.frustumCulled = false, scraps.castShadow = true;
  for (let i = 0; i < SCRAPS; i++) scraps.setColorAt(i, tint.setHex(i % 9 === 0 ? ORANGE : i % 4 === 0 ? 0xd9d9d9 : PAPER));
  scene.add(scraps, puffs, puffInk);
  const spin = new THREE.Euler();
  /** Each scrap where `where` says it is (null: not out), tumbling. */
  function blow(t: number, where: (i: number, a: number, b: number, c: number) => (readonly [P, number]) | null) {
    for (let i = 0; i < SCRAPS; i++) {
      const [a, b, c] = [scrapSeed[i * 4]!, scrapSeed[i * 4 + 1]!, scrapSeed[i * 4 + 2]!], w = where(i, a, b, c);
      if (w) m4.compose(at3.set(...w[0]), q4.setFromEuler(spin.set(t * (3 + a * 6), t * (2 + b * 5), c * 6)), size3.setScalar(w[1]));
      else m4.makeScale(0, 0, 0);
      scraps.setMatrixAt(i, m4);
    }
    scraps.instanceMatrix.needsUpdate = true;
  }
  /** Dust off something that landed at `at`, `s` seconds ago: a ring of puffs, `wide` metres out. */
  function dust(at: P | null, s: number, wide: number) {
    const on = !!at && s > 0 && s < 1.5;
    puffs.visible = puffInk.visible = on;
    if (!on || !at) return;
    for (let i = 0; i < PUFFS; i++) {
      const [n1, n2, n3] = [scrapSeed[i * 3]!, scrapSeed[i * 3 + 1]!, scrapSeed[i * 3 + 2]!], life = 0.45 + n3 * 0.5, a = n1 * Math.PI * 2, d = wide * (0.25 + 0.75 * easeOut(s / 1.1)) * (0.45 + n2 * 0.6), k = (0.025 + n3 * n3 * 0.05) * wide * Math.sin(clamp01(s / life) * Math.PI) ** 0.6;
      m4.compose(at3.set(at[0] + Math.cos(a) * d * 1.3, at[1] + k * 0.4 + s * (0.1 + n2 * 0.35), at[2] + Math.sin(a) * d * 0.8), q4.identity(), size3.setScalar(Math.max(1e-4, k)));
      puffs.setMatrixAt(i, m4), puffInk.setMatrixAt(i, m4);
    }
    puffs.instanceMatrix.needsUpdate = puffInk.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- the shots ---------------- */

  // From the first blink to every folder turned: one move, no cut.
  const long = rail([
    [0, [-3.4, 1.0, 10.5], [-5.6, 1.45, 2.5], 36],
    [4.8, [-4.6, 0.8, 8.4], [-5.9, 1.4, 2.5], 36],
    [6.3, [1.5, 2.6, 15], [-1.5, 3, 0], 46],
    [7.6, [15, 26, 40], [0, 34, 0], 54],
    [8.6, [8, 53, 27], [0, 56.4, 3.5], 46],
    [11.2, [7, 52.6, 25], [0, 56.6, 3.5], 45],
    [12.7, [26, 38, 118], [2, 30, 0], 48],
    [14, [43, 15.4, 185], [18, 20, 60], 44],
    [16, [42, 14.4, 186.5], [17, 19.5, 60], 40],
  ]);
  const show = (o: { tower?: boolean; country?: boolean; walls?: boolean; craft?: boolean; guards?: boolean; crew?: boolean; scraps?: boolean; print?: number }) => {
    tower.root.visible = !!o.tower, folders.visible = folderInk.visible = !!o.country, feet.forEach((f) => (f.value = o.country ? 1 : 0)), walls.visible = !!o.walls, craft.visible = !!o.craft, scraps.visible = !!o.scraps;
    for (const g of guards) g.f.root.visible = !!o.guards;
    for (const c of crew) c.f.root.visible = !!o.crew;
    pilot.root.visible = !!o.craft, printed.visible = (o.print ?? 1) > 0, print.opacity = o.print ?? 1;
    cursor.visible = one.visible = chute.visible = cord.visible = flap.visible = puffs.visible = puffInk.visible = false;
    hemi.intensity = DAY.fill, sun.intensity = DAY.sun, scene.environmentIntensity = DAY.room, lampLight.intensity = 0, fog.near = 70, fog.far = 420;
  };

  function typing(t: number): Key {
    show({ tower: true, country: t > 7, guards: t > 11.5, print: span(t, 7, 11) * 0.62 });
    const w = tower.at(t), since = t - AT.commit;
    fog.near = lerp(6, 70, span(t, 5.5, 8)), fog.far = lerp(46, 420, span(t, 5.5, 8) ** 2);
    cursor.visible = since < 0 ? t % 1.06 < 0.56 || t > 4.5 : t < SLAM - 0.3;
    // Each blink it stands up out of the paper; typing, it leans into the line.
    const pop = since < 0 ? span(t % 1.06, 0, 0.12, easeOut) : 1;
    cursor.position.set(since < 0 ? LEFT + 0.2 : w.x + 0.25, w.y, DEEP / 2 - 0.4), cursor.scale.set(1 + (1 - pop) * 0.5, 0.35 + pop * 0.65, 1);
    cursor.rotation.z = since > 0 && since < 2 ? -0.09 : 0;
    one.visible = t < 7;
    if (t > 7) drawCountry(t);
    dust([-0.5, TOP - 4.5, DEEP / 2 + 0.6], t - SLAM, 8.5);
    for (const [i, g] of guards.entries()) {
      // Talking among themselves until it reaches them: the head goes first, then the shoulders, then the feet.
      const s = t - AT.noticed - g.hears, body = span(s, 0.14, 0.5), start = ring(s, 0, 1.6, 5) * 0.2;
      strike(g.f, "stand", t + i);
      g.f.root.rotation.y = g.idle * (1 - body);
      turn(g.f, { ...REST, head: [Math.sin(t * 5 + i * 2) * 0.1 * (s < 0 ? 1 : 0) + start, Math.sin(t * 2.3 + i) * 0.06, clamp(-g.idle * (span(s, 0, 0.2) - body) * 0.8, 1.2)], spine: [-0.05 + start * 0.4] });
      if (s < 0) turn(g.f, { armR: [0.9 + Math.sin(t * 6 + i) * 0.25, 0.25], elbowR: [0.9] }, (i % 3 === 0 ? 1 : 0) * (0.5 + 0.5 * Math.sin(t * 1.7 + i)));
    }
    lit(t < 7 ? [-2, 3, 0] : t < 12 ? [0, 45, 0] : [36, 8, 170], t < 7 ? 26 : t < 12 ? 60 : 34);
    const c = long(t), jolt = ring(t, SLAM, 9, 5) * 0.35;
    return [t, [c[1][0], c[1][1] + jolt, c[1][2]], c[2], c[3]];
  }

  /** The bench: everyone sat, swaying with the machine, the cords of their heads loose. */
  function seat(t: number, rough: number) {
    crew.forEach(({ f, z }, i) => {
      craft.add(f.root);
      f.root.position.set(-0.74, 0.62 - f.dims.hip, z), f.root.rotation.set(0, -Math.PI / 2, 0);
      strike(f, "stand", t + i * 0.7);
      const sway = Math.sin(t * 2.1 + i * 0.5) * 0.05 * rough, nod = Math.sin(t * 7.3 + i * 1.7) * 0.03 * rough;
      turn(f, { ...SIT, spine: [-0.1 + nod, sway], head: [nod * 1.6 - 0.04, -sway * 0.9] });
      f.root.position.y += Math.abs(Math.sin(t * 7.3 + i)) * 0.012 * rough;
    });
    strike(pilot, "stand", t), pilot.root.position.set(0, -0.1, -LONG / 2 + 0.6), turn(pilot, SIT);
  }
  function fly(t: number) {
    rotor.rotation.y = t * 31, tail.rotation.x = t * 47;
    // The lamp hangs behind the machine's own sway.
    flex.rotation.set(Math.sin(t * 2.1 - 0.7) * 0.26, 0, Math.sin(t * 1.55) * 0.12);
  }

  function low(t: number, s: number): Key {
    show({ walls: true, craft: true, crew: true, scraps: true, print: 0.85 });
    const f = flight(s);
    craft.position.set(0, f.y, f.z), craft.rotation.set(f.pitch, 0, Math.sin(s * 1.9) * 0.07);
    fly(t), seat(t, 1.4);
    hang(t, 0.8);
    blow(t, (i, a, b, c) => {
      const born = (i / SCRAPS) * 6.6 - 0.4, age = s - born;
      if (age < 0 || age > 1.9) return null;
      const o = flight(born), side = (a - 0.5) * 2, out = side * (2.5 + age * 7);
      return [[out, 0.15 + Math.sin(clamp01(age / 1.9) * Math.PI) * (1.2 + b * 4.6), o.z - 2 - age * (10 + c * 9)], 0.8 + b * 1.3];
    });
    lit([0, 2, f.z], 26), fog.near = 60, fog.far = 230;
    if (s < 2.75) {
      // Lying in the road, looking up as it goes over.
      const past = span(s, 1.9, 2.75);
      return [t, [4.6, 1.1, 34 - s * 1.2], [lerp(0.5, 0.3, past), lerp(f.y * 0.7, f.y + 0.6, past), f.z], lerp(30, 58, span(s, 0.2, 2.5))];
    }
    const u = span(s, 2.75, 6);
    return [t, [lerp(17, 7.4, u), f.y * 0.55 + lerp(-0.4, 2.4, u), f.z + lerp(-7, 0.9, u)], [0, lerp(f.y + 0.3, f.y + 1, u), f.z + lerp(1.2, 0.1, u)], lerp(44, 38, u)];
  }
  /** The flap at the back edge of the door. */
  function hang(t: number, wild: number) {
    flap.visible = true, craft.add(flap), flap.position.set(HALF + 0.09, ROOF - 0.12, DOOR + 0.18), flap.rotation.set(0, Math.PI / 2 - 0.25, 0), ripple(t, wild);
  }

  function cabin(t: number, s: number): Key {
    show({ craft: true, crew: true, scraps: true, print: 0.85 });
    const f = flight(3 + s * 0.35);
    craft.position.set(0, 30, 0), craft.rotation.set(-0.06 + f.pitch * 0.3, 0, Math.sin(t * 1.9) * 0.05);
    fly(t), seat(t, 1);
    blow(t, (_, a, b, c) => [[-3 - a * 14, 27 + b * 9, ((c * 60 + s * 30) % 60) - 30], 1]);
    // Indoors: the day comes in by the windows, and the lamp warms it.
    hemi.intensity = 0.42, sun.intensity = 0.7, scene.environmentIntensity = 0.45, lampLight.intensity = 2.5 + Math.sin(t * 23) * 0.1;
    craft.updateMatrixWorld(true), bulb.getWorldPosition(lampLight.position), lampLight.position.y -= 0.12;
    lit([0, 31, 0], 8);
    // "Who packed their own?" They look at the pilot; then at each other; then at you. You look at us.
    const [a, b, c] = [crew[0]!.f, crew[1]!.f, crew[2]!.f], y = hero.f, look = (f: Figure, to: number, at: number, tip = 0) => turn(f, { head: [tip, 0, to], spine: [-0.1, 0, to * 0.18] }, span(s, at, at + 0.22));
    look(a, 0.95, 0.75), look(b, 1.05, 0.95), look(c, 1.1, 1.2), look(y, 1.15, 1.5);
    look(a, -1.05, 3.2), look(b, 1.05, 3.5), look(c, 1.1, 3.9, -0.35), look(b, -1.0, 4.1), look(c, 0.35, 4.4, -0.55);
    // A pat at the shoulder strap, to see that there is one.
    turn(c, { armL: [0.95, 0.75], elbowL: [2] }, span(s, 3.9, 4.15) * (1 - span(s, 4.9, 5.2)));
    look(a, -1.15, 5.15), look(b, -1.15, 5.3), look(c, -1.2, 5.5);
    turn(y, { head: [-0.5, 0.05, -0.2], spine: [-0.2] }, span(s, 3.6, 3.9));
    turn(y, { head: [0.06, 0.1, 0.42], spine: [-0.02] }, span(s, 5.6, 6.1));
    turn(y, { armL: [0.55, -0.75], armR: [0.55, 0.75], elbowL: [1.9], elbowR: [1.9] }, span(s, 6.1, 6.3) * (1 - span(s, 6.75, 6.98)));
    const u = span(s, 0, 4.6), v = span(s, 4.9, 6.9), shake = Math.sin(t * 37) * 0.006;
    const from = mix(mix([2.55, 1.42, -0.1], [2.2, 1.35, 0.15], u), [1.35, 1.3, 1.15], v), at = mix(mix([-0.7, 1, -0.05], [-0.7, 1, 0.1], u), [-0.7, 1.12, 1.5], v);
    return [t, [from[0], from[1] + 30 + shake, from[2]], [at[0], at[1] + 30, at[2]], lerp(54, 46, v)];
  }

  function stop(t: number, s: number): Key {
    show({ tower: true, country: true, craft: true, crew: true, print: 0.62 });
    tower.at(t), drawCountry(t);
    craft.position.set(HOVER[0], HOVER[1] + Math.sin(t * 1.7) * 0.1, HOVER[2]), craft.rotation.set(Math.sin(t * 1.3) * 0.02, 0, -0.05 + Math.sin(t * 1.1) * 0.02);
    fly(t), seat(t, 0.6);
    lit([HOVER[0], 58, HOVER[2]], 14);
    // You: two steps to the sill, a look down, second thoughts, and out.
    const out = s - KICK, h = hero.f, step = span(s, 0, 0.95), x = lerp(-0.1, HALF + 0.36, step), gone = Math.max(0, out), slow = gone * 0.8;
    strike(h, "stand", t, 2.6 * (1 - span(s, 0.7, 1)), x);
    h.root.rotation.set(0, -Math.PI / 2, 0), h.root.position.set(x + slow * 2.7, -4.9 * slow * slow + slow * 0.6, 0.35);
    turn(h, REST);
    turn(h, { spine: [-0.5], head: [-0.75], armR: [0.6, 1.0], elbowR: [0.3], armL: [-0.5, -0.8] }, span(s, 0.95, 1.35));
    turn(h, { spine: [0.28], head: [-0.35], legL: [0.3], kneeL: [-0.35], armL: [0.9, -1.1], armR: [0.75, 1.15] }, span(s, 1.7, 2.1));
    if (out > 0) {
      // The back goes first, the arms and legs are still on the sill.
      const k = span(out, 0, 0.16);
      turn(h, { spine: [0.6], head: [0.5], armL: [-1.1, -1.4], armR: [-0.7, 1.2], legL: [-0.6, -0.2], legR: [-0.9, 0.2], kneeL: [-0.9], kneeR: [-0.5] }, k);
      const w = Math.sin(t * 17) * 0.4;
      turn(h, { spine: [0.1], armL: [w, -2.2], armR: [-w, 2.2], legL: [-w * 1.4, -0.45], legR: [w * 1.4, 0.45], kneeL: [-0.5], kneeR: [-0.5] }, span(out, 0.3, 0.6));
      h.joints.tumble!.rotation.x = -1.15 * span(out, 0.05, 1.1);
    }
    // The boot: weight back, knee up, and through. Then a look over the side to see how it went.
    const b = boot.f, wind = span(s, KICK - 0.62, KICK - 0.16), hit = clamp01((s - (KICK - 0.13)) / 0.13) ** 1.6, back = span(s, KICK + 0.45, KICK + 0.95), lean = span(s, KICK + 1, KICK + 1.5);
    strike(b, "stand", t);
    b.root.rotation.set(0, -Math.PI / 2, 0), b.root.position.set(lerp(lerp(-0.34, HALF - 0.62, span(s, 0.9, 1.6)), HALF + 0.1, span(s, KICK + 0.6, KICK + 1.1)) + hit * (1 - back) * 0.2, 0, 0.35);
    turn(b, REST);
    turn(b, { spine: [0.3, 0, 0.3], legR: [1.35, 0.1], kneeR: [-1.9], armL: [0.8, -0.7], armR: [-0.7, 0.5], elbowL: [1.2] }, wind * (1 - hit) * (1 - back));
    turn(b, { tumble: [0.32], spine: [0.1, 0, -0.35], legR: [1.42, 0.05], kneeR: [-0.05], armL: [-0.8, -0.9], armR: [0.9, 0.8], elbowL: [0.5], elbowR: [0.8] }, hit * (1 - back));
    turn(b, { spine: [-0.7], head: [-0.6], armL: [0.3, -0.5] }, lean);
    // The canvas comes away with you.
    const rip = span(s, KICK + 0.02, KICK + 0.16);
    hang(t, 0.35 + rip * 0.65);
    if (rip >= 1) fist(h, t, s);
    const u = span(s, 0, KICK - 0.2), w = span(out, 0.5, 2.4), bump = ring(s, KICK, 7, 6) * 0.12;
    return [t, [HOVER[0] + lerp(3.9, 3.3, u), HOVER[1] + lerp(-1.9, -1.2, u) + bump, HOVER[2] + lerp(-5.2, -4.3, u)], [HOVER[0] + 1.2, HOVER[1] + lerp(0.9, 1.05, u) - w * 0.2, HOVER[2] + 0.2], lerp(46, 40, u) - w * 7];
  }
  const palm = new THREE.Vector3();
  /** The torn canvas streaming up out of your right fist as you drop. */
  function fist(h: Figure, t: number, s: number) {
    scene.add(flap);
    h.root.parent?.updateMatrixWorld(true), h.joints.hand!.getWorldPosition(palm);
    flap.position.copy(palm), flap.rotation.set(Math.PI + Math.sin(t * 5) * 0.2, s, Math.sin(t * 7) * 0.25), ripple(t, 1);
  }

  function fall(t: number, s: number): Key {
    show({ tower: true, country: true, scraps: true, print: 0.62 });
    tower.at(t), drawCountry(t);
    const h = hero.f, y = fallY(s), open = s - OPEN, w = Math.sin(t * 9), w2 = Math.cos(t * 7.3), hx = 18.5, hz = 23;
    h.root.visible = true, scene.add(h.root);
    h.root.position.set(hx, y, hz), h.root.rotation.set(0, lerp(-0.7, -1.45, span(s, 0, 1.2)) - 0.85 * span(s, 1.7, 2.5) + 0.7 * span(s, 3, 3.5) - 0.6 * span(s, OPEN, OPEN + 1) + Math.sin(t * 0.9) * 0.1, 0);
    lit([hx, y, hz], 16);
    // Belly down, arms and legs out, everything flapping.
    strike(h, "stand", t);
    const falling: Turns = { tumble: [-0.95 + w2 * 0.07, w * 0.07], spine: [0.35], head: [0.55, 0, w2 * 0.12], armL: [0.5 + w * 0.3, -1.9], armR: [0.5 - w * 0.3, 1.9], elbowL: [0.6 + w2 * 0.2], elbowR: [0.6 - w2 * 0.2], legL: [-0.35 + w * 0.22, -0.35], legR: [-0.35 - w * 0.22, 0.35], kneeL: [-0.9 - w2 * 0.3], kneeR: [-0.9 + w2 * 0.3] };
    turn(h, falling);
    // The first cord: find it, brace, and heave. It comes off.
    const find = span(s, CORD1 - 0.75, CORD1 - 0.4), yank = clamp01((s - CORD1) / 0.12), held = 1 - span(s, 3, 3.3);
    turn(h, { armR: [1.05, -0.6], elbowR: [1.95], head: [-0.25, 0, -0.35], spine: [0.1 - 0.15 * span(s, CORD1 - 0.3, CORD1), 0, 0.2] }, find * held);
    turn(h, { armR: [0.7, 1.35], elbowR: [1.0], spine: [0.5, 0, -0.45], head: [0.2, 0, -0.5] }, yank * held);
    // Held up in front of the face. That is a handle. Then at us.
    turn(h, { armR: [1.5, 0.3], elbowR: [1.15], head: [0.1, 0, -0.4], spine: [0.3, 0, -0.1] }, span(s, 1.75, 2.05) * held);
    turn(h, { head: [0.55, 0.12, 0.55] }, span(s, 2.35, 2.55) * held);
    cord.visible = s > CORD1 && s < 3.6;
    // The other one, on the other side, with both feet in it.
    const find2 = span(s, CORD2 - 0.6, CORD2 - 0.3), yank2 = clamp01((s - CORD2) / 0.12);
    turn(h, { armL: [1.05, 0.6], elbowL: [1.95], head: [-0.3, 0, 0.35], spine: [-0.1, 0, -0.25], legL: [0.9, -0.2], legR: [0.9, 0.2], kneeL: [-1.6], kneeR: [-1.6] }, find2 * (1 - span(open, 0, 0.2)));
    turn(h, { armL: [0.7, -1.4], elbowL: [0.9], spine: [0.5, 0, 0.5], legL: [-0.3, -0.3], legR: [-0.3, 0.3] }, yank2 * (1 - span(open, 0, 0.2)));
    // It opens: the harness stops first, the legs swing through under it and settle.
    if (open > 0) {
      const over = Math.exp(-open * 1.5), swing = Math.cos(open * 4.2) * over;
      turn(h, { tumble: [-0.75 * swing, Math.sin(open * 2.6) * 0.16 * over], spine: [0.1 + 0.25 * swing], head: [0.75 - 0.9 * span(open, 1.2, 1.7), 0, 0.3 * span(open, 1.2, 1.7)], armL: [Math.PI - 0.15, -0.3], armR: [Math.PI - 0.15, 0.3], elbowL: [0.15], elbowR: [0.15],
        legL: [0.25 - 1.0 * swing, -0.12], legR: [0.15 - 0.8 * Math.cos(open * 4.2 - 0.5) * over, 0.12], kneeL: [-0.5 - 0.4 * over], kneeR: [-0.4 - 0.4 * over] }, span(open, 0, 0.14));
    }
    h.root.updateMatrixWorld(true), h.joints.hand!.getWorldPosition(cord.position);
    // Lost out of the hand, it is left behind above you.
    if (s > 3.05) cord.position.y += (s - 3.05) ** 2 * 9 + 0.2, cord.position.z += (s - 3.05) * 1.5;
    cord.rotation.set(Math.PI + w * 0.4, 0, w2 * 0.5);
    chute.visible = open > -0.1;
    if (chute.visible) {
      const fill = span(open, 0.12, 0.55), over = 1 + ring(open, 0.45, 1.7, 3.4) * 0.22, rise = span(open, -0.1, 0.2);
      chute.position.set(hx, y, hz), chute.rotation.set(Math.sin(open * 2.1) * 0.08, 0, Math.sin(open * 2.6 + 0.4) * 0.1);
      chute.scale.set(Math.max(0.08, lerp(0.14, 1, fill) * over), lerp(0.35, 1, rise) * (1 + (1 - fill) * 0.28), Math.max(0.08, lerp(0.14, 1, fill) * over));
    }
    blow(t, (_, a, b, c) => [[hx - 11 + a * 22, y - 13 + ((b * 26 + s * 7 * (s > OPEN ? 0.5 : 1)) % 26), hz - 14 + c * 20], 0.7]);
    // The lens falls with you, a little behind the news.
    const cy = fallY(Math.max(0, s - 0.22)) + (s > OPEN ? 0 : -0.1), wide = span(open, 0, 0.85), near = span(s, 0.2, 2.2) * (1 - span(s, 2.9, 3.6));
    const d = lerp(lerp(4.6, 3.1, near), 7.8, wide);
    return [t, [hx + d * 0.72, cy + lerp(0.2, -1.6, wide), hz + d * 0.7], [hx - 0.25, y + lerp(0.95, 2.5, wide), hz], lerp(44, 50, wide)];
  }

  // In the level the tower stands past the fog, so it wears the same paper without it.
  const bare = new Map<THREE.Material, THREE.Material>(tower.materials.map((m) => [m, Object.assign(m.clone(), { fog: false })])), foggy = new Map([...bare].map(([a, b]) => [b, a]));
  const wear = (far: boolean) => tower.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
    const of = far ? bare : foggy, on = o.material as THREE.Material | THREE.Material[];
    o.material = Array.isArray(on) ? on.map((m) => of.get(m) ?? m) : of.get(on) ?? on;
  });
  const shots: Record<ShotId, (t: number, s: number) => Key> = { blink: typing, commit: typing, noticed: typing, low, cabin, stop, fall, land: fall };
  return {
    scene, sun,
    draw(t, camera) {
      const { id, s } = shotAt(t), [, from, at, fov] = shots[id](t, s);
      camera.position.set(...from), camera.lookAt(...at), aimLens(camera, fov);
      scene.updateMatrixWorld(true), crowd.update();
    },
    lend(world, spawn) {
      const far = 205;
      tower.at(AT.land), tower.root.visible = true, tower.root.rotation.set(0, spawn.yaw, 0);
      tower.root.position.set(spawn.x - Math.sin(spawn.yaw) * far, -2, spawn.z - Math.cos(spawn.yaw) * far);
      wear(true);
      world.add(tower.root, puffs, puffInk);
    },
    reclaim() {
      wear(false), tower.root.position.set(0, 0, 0), tower.root.rotation.set(0, 0, 0);
      scene.add(tower.root, puffs, puffInk);
    },
    touch: (at, s) => dust(at, s, 1.9),
    strike() {
      puffs.removeFromParent(), puffInk.removeFromParent();
      printTex.dispose();
      scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); });
    },
  };
}
const clamp = (v: number, to: number) => Math.max(-to, Math.min(to, v));
/** The lens for a wide screen; a tall one is opened up so the same thing still fits across it. */
export function aimLens(camera: THREE.PerspectiveCamera, fov: number) {
  const wide = 1.5, k = Math.min(1, camera.aspect / wide), half = Math.tan((fov * Math.PI) / 360);
  camera.fov = Math.min(100, (Math.atan(half / Math.max(0.45, k)) * 360) / Math.PI), camera.updateProjectionMatrix();
}

/** The landing's camera, `s` seconds in: low in front, then round behind you to where the game's own stands. */
export function landingCam(game: Game, s: number): { from: P; at: P; fov: number; mine: number } {
  const you = game.you(), yaw = game.map.spawn.yaw, round = span(s, 2.2, 4.9), a = yaw + lerp(0.45, Math.PI - 0.2, round), d = lerp(lerp(5.4, 4.5, span(s, 0.4, 2)), 5.2, round), floor = game.ground(you.x, you.z, Infinity);
  const x = you.x - Math.sin(a) * d, z = you.z - Math.cos(a) * d, h = lerp(0.55, 2.2, round) + ring(s, 0.45, 9, 6) * 0.1;
  return { from: [x, Math.max(floor + h, game.terrain.height(x, z) + 0.4), z], at: [you.x, Math.min(you.y, floor + 2.6) + lerp(0.75, 1.6, round), you.z], fov: lerp(46, 60, round), mine: span(s, 4.1, 5.8) };
}

/* ---------------- what is heard, and what is over the picture ---------------- */

const TICK: Voice = { noise: 2600, tone: { wave: "square", from: 1500, to: 900 }, seconds: 0.03, volume: 0.09 }, THUD: Voice = { noise: 140, tone: { wave: "sine", from: 120, to: 34 }, seconds: 0.8, volume: 0.5 };
const CHOP: Voice = { noise: 110, seconds: 0.085, volume: 0.42 }, RIP: Voice = { noise: 2800, seconds: 0.4, volume: 0.3 }, KNOCK: Voice = { noise: 320, tone: { wave: "triangle", from: 190, to: 60 }, seconds: 0.18, volume: 0.4 };
const ALARM: Voice = { tone: { wave: "sawtooth", from: 330, to: 470 }, seconds: 0.55, volume: 0.09 }, WIND: Voice = { noise: 520, seconds: 0.9, volume: 0.12 }, BLIP: Voice = { tone: { wave: "sine", from: 760, to: 740 }, seconds: 0.09, volume: 0.08 };
const SNAP: Voice = { noise: 700, tone: { wave: "triangle", from: 240, to: 90 }, seconds: 0.35, volume: 0.42 }, PLINK: Voice = { tone: { wave: "triangle", from: 1500, to: 820 }, seconds: 0.16, volume: 0.13 };
const CUES: [number, Voice, number?][] = [
  ...[0, 1.06, 2.12, 3.18, 4.24].map((t): [number, Voice] => [t + 0.02, BLIP]),
  ...Array.from({ length: 46 }, (_, i): [number, Voice, number] => [AT.commit + 3.1 * ((i + 0.6) / 46) ** 0.62, TICK, 0.6 + (i % 3) * 0.2]),
  [SLAM, THUD], ...[11.6, 12.5, 13.4, 14.3].map((t): [number, Voice] => [t, ALARM]), ...Array.from({ length: 11 }, (_, i): [number, Voice, number] => [13.2 + i * 0.1, KNOCK, 0.22]),
  ...Array.from({ length: Math.round(18 / 0.115) }, (_, i): [number, Voice, number] => { const t = AT.low + i * 0.115; return [t, CHOP, t < 18.4 ? 0.15 + 0.85 * ((t - 16) / 2.4) ** 2 : t < AT.cabin ? 0.8 : t < AT.stop ? 0.4 : 0.6]; }),
  [AT.stop + KICK, KNOCK, 1.4], [AT.stop + KICK + 0.06, RIP], ...Array.from({ length: 8 }, (_, i): [number, Voice] => [AT.stop + KICK + 0.6 + i * 0.75, WIND]),
  [AT.fall + CORD1, PLINK], [AT.fall + CORD2, RIP, 0.6], [AT.fall + OPEN + 0.3, SNAP], [AT.land + 0.45, THUD, 0.7],
];
/** Plays whatever falls between two seconds of the film. */
export function hear(from: number, to: number) { for (const [t, v, k = 1] of CUES) if (t >= from && t < to) play(v, k); }

/** The film's screen over the pictures: the bars, who is on the radio and what they say, and the title. */
export function mountOpening() {
  const root = Object.assign(document.createElement("section"), { id: "opening", className: "opening", hidden: true });
  root.setAttribute("aria-live", "polite");
  root.innerHTML = `<i class="matte" aria-hidden="true"></i><i class="matte" aria-hidden="true"></i><h2></h2><p class="said"><b></b><span></span></p><p class="skip">Any key to skip</p>`;
  document.body.append(root);
  const title = root.querySelector("h2")!, said = root.querySelector<HTMLElement>(".said")!, who = said.querySelector("b")!, text = said.querySelector("span")!;
  return {
    root,
    draw(f: Frame) {
      root.hidden = f.scene?.id !== "opening";
      if (root.hidden) return;
      const card = f.cards[0];
      // The bars leave as the camera becomes yours.
      root.style.setProperty("--bars", Math.min(span(f.t, 0, 0.8), 1 - span(f.t, 45.2, 46.6)).toFixed(3));
      root.style.setProperty("--in", (card ? Math.min(1, card.since / 0.22) * f.out : 0).toFixed(3));
      title.textContent = card?.card.text ?? "";
      said.hidden = !f.line || f.t > 46.4;
      if (who.textContent !== (f.line?.who ?? "")) who.textContent = f.line?.who ?? "";
      if (text.textContent !== (f.line?.text ?? "")) text.textContent = f.line?.text ?? "";
    },
  };
}
