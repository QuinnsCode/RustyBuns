// The places of src/world/poi.ts drawn on the open ground, and on the corner map. Each kind is one instanced mesh
// (a handful of draw calls for every place in the world), and only those near you are laid out each frame.
// A tape is a stump with a tape on it; a fire is logs in a ring of stones, burning once lit; a landmark is a tall lookout mast; a sighting
// board hangs in a town, its region's row of three buildings (a gas station, a diner and a motel in the Pine Barrens; town-kits.ts, town-view.ts), whose door walks you in (towns.ts), or on an island at a fish shed; a cabin is log walls under a pitched roof with a plank door and a lamp-lit window beside it (walls you can't walk through: poi.ts inWalls); and the next sign of a contract you took is a pale wisp over the spot (hunts.ts).
// worldView (view.ts) owns the camera, the toast and the map; this asks it for none of them, it is handed what it needs.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { esc } from "@rustybuns/util";
import { icon } from "../icons.ts";
import { REGIONS } from "../regions.ts";
import { ownerAt } from "./world.ts";
import { ALL, arrive, marked, POIS, SEE_R, yawOf, type Log, type Poi } from "./poi.ts";
import { huntsIn, nextClues, track, type Hunt } from "./hunts.ts";
import { townFronts } from "./town-view.ts";
import { kitOf } from "./town-kits.ts";
import { glowMap } from "./cave-view.ts";
import { STONE, stump } from "./flora.ts";
import { cabin, CABIN_FACE, campfire, caveMouth, flame, mast, MAST_LAMP, tape } from "./poi-models.ts";
import { stony } from "./stony.ts";

export interface PlaceHooks {
  /** What the journey remembers, or null while there is none. */
  log(): Log | null;
  /** Walked up to a tape (`first` the first time), a fire or a cabin, or read a sighting board inside its town. A line comes back for the toast. */
  reach(p: Poi, first: boolean): string | void;
  /** A landmark came on screen for the first time. */
  sight(p: Poi): void;
  /** Went down a cave (its mouth): the journey remembers it, and that region's cave papers open in the Book (#7700). */
  down?(p: Poi): void;
  /** Travelled to a lit fire (the big map, an agent): you stand at it without walking up. A line comes back for the toast. */
  travelled?(p: Poi): string | void;
  /** Read the next sign of a contract (already marked in the journey: save it). `last`: its creature now waits at the lair. */
  sign?(h: Hunt, sign: string, last: boolean): void;
}

/** The places a view draws: `all` of them, those `near` where you stand (walked up to, landmarks seen), and the
 *  region whose contracts' signs show there (or those `hunts`). The continent's by default; a pack's island has its own (view.ts). */
export interface PlaceSet { all: readonly Poi[]; near(me: { x: number; z: number }): readonly Poi[]; region(me: { x: number; z: number }): number; hunts?: readonly Hunt[] }
const CONTINENT: PlaceSet = { all: ALL, near: (me) => POIS.get(ownerAt(me.x, me.z)) ?? [], region: (me) => ownerAt(me.x, me.z) };

const DRAW_R = 1800; // metres: places farther than this aren't laid out
/** Metres: each kind is drawn as far as you could make it out. A mast is a mark on the skyline, plain past CLOSE. */
const SEEN: Record<Poi["kind"], number> = { tape: 160, fire: 160, cabin: 420, cave: 420, board: DRAW_R, landmark: DRAW_R }, CLOSE = 200;
const WISP = 0xe8f4ff;
const DOOR = 0x4e3220, LAMP = 0xffc766, SHED = 0x7a3b30, CORK = 0xc89b5e, ROCK = 0x6a6258, THROAT = 0x050403;
/** `door`: walked up to a town's front door (a sighting board's place) or a cave's mouth; the world walks you in. */
export function poiView(group: THREE.Group, camera: THREE.Camera, groundY: (x: number, z: number) => number, hooks: PlaceHooks | undefined, door?: (p: Poi) => void, set = CONTINENT, caseSigns: () => readonly { x: number; z: number }[] = () => []) {
  const cap = set.all.length || 1;
  const mesh = (g: THREE.BufferGeometry, color: number, basic = false) => {
    const m = new THREE.InstancedMesh(g, basic ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }), cap);
    m.count = 0; m.frustumCulled = false; group.add(m);
    return m;
  };
  /** One draw call for all of a kind, its colours in its vertices; `basic`: it lights itself. */
  const painted = (g: THREE.BufferGeometry, basic = false) => {
    const m = new THREE.InstancedMesh(g, basic ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), cap);
    m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = !basic; group.add(m);
    return m;
  };
  const stumps = painted(stump()), tapes = painted(tape(), true), fires = painted(campfire()), flames = painted(flame(), true);
  // the ground round a lit fire takes its light
  const glows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowMap(), color: 0xff8a30, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), cap);
  glows.count = 0; glows.frustumCulled = false; group.add(glows);
  const masts = painted(mast()), farMasts = painted(mast(true)), lamps = mesh(new THREE.SphereGeometry(0.45, 12, 8), 0xffd890, true);
  lamps.material.color.multiplyScalar(2);
  // A town's fronts, its region's building kit (town-kits.ts): each colour one instanced mesh, laid once per town round
  // its door. A kit's meshes are made the first time one of its towns is near (`fronts` is every kit's made so far).
  const kits = new Map<number, THREE.InstancedMesh[]>(), fronts: THREE.InstancedMesh[] = [];
  const frontsOf = (n: number) => {
    const k = kitOf(n);
    let ms = kits.get(k.n);
    if (!ms) {
      ms = townFronts(k).map((f) => {
        const m = new THREE.InstancedMesh(f.geo, f.mat ?? (f.basic ? new THREE.MeshBasicMaterial({ color: f.color }) : new THREE.MeshLambertMaterial({ color: f.color })), cap);
        m.count = 0; m.frustumCulled = false; group.add(m);
        return m;
      });
      kits.set(k.n, ms); fronts.push(...ms); all.push(...ms);
    }
    return ms;
  };
  const wisps = mesh(new THREE.OctahedronGeometry(0.7), WISP, true);
  // A cabin of logs (poi-models.ts). On its +z face a plank door, and beside it a window with a lamp behind it: unlit by
  // the sun, so it glows after dark.
  const cabins = painted(cabin());
  const doors = mesh(new THREE.BoxGeometry(0.95, 1.95, 0.08).translate(0.9, 1.0, CABIN_FACE), DOOR);
  const panes = mesh(new THREE.PlaneGeometry(0.9, 0.7).translate(-1.2, 1.45, CABIN_FACE + 0.01), LAMP, true);
  // A board with no town to walk into (an island's): a fish shed, 6 by 4 m under a pitched roof, and the board on two posts before it.
  const shedRoof = new THREE.ConeGeometry(4.6, 1.8, 4).rotateY(Math.PI / 4).scale(1.15, 1, 0.75).translate(0, 3.3, 0);
  const sheds = mesh(mergeGeometries([new THREE.BoxGeometry(6, 2.4, 4).translate(0, 1.2, 0), shedRoof]) ?? new THREE.BoxGeometry(6, 2.4, 4), SHED);
  const corks = mesh(mergeGeometries([new THREE.BoxGeometry(1.8, 1.2, 0.12).translate(0, 1.7, 3.2), new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(-0.8, 1.15, 3.2), new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(0.8, 1.15, 3.2)]) ?? new THREE.BoxGeometry(1.8, 1.2, 0.12), CORK);
  // A cave mouth (caves.ts): a hump of broken rock open toward +z, black inside, that you walk into; its stone is its land's.
  const mouths = new THREE.InstancedMesh(caveMouth(), stony(new THREE.MeshStandardMaterial({ color: ROCK, roughness: 0.95, flatShading: true })), cap);
  mouths.count = 0; mouths.frustumCulled = false; mouths.castShadow = mouths.receiveShadow = true; group.add(mouths);
  const throats = mesh(new THREE.CircleGeometry(2.3, 18, 0, Math.PI).scale(1, 1.6, 1).translate(0, 0, 1.6), THROAT, true), plain = new THREE.Color(1, 1, 1);
  const all: THREE.InstancedMesh[] = [stumps, tapes, fires, flames, glows, masts, farMasts, lamps, wisps, cabins, doors, panes, sheds, corks, mouths, throats, ...fronts];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), sc = new THREE.Vector3();
  const put = (im: THREE.InstancedMesh, x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1) => {
    q.setFromAxisAngle(up, yaw);
    im.setMatrixAt(im.count++, m4.compose(at.set(x, y, z), q, sc.set(sx, sy, sx)));
  };
  const reached = new Set<string>();
  let clock = 0;
  const log = () => hooks?.log() ?? null;

  return {
    /** One frame: lays out the places near `me` (in `open` regions), and returns toasts for what you reached or saw. */
    update(dt: number, me: { x: number; z: number }, open: ReadonlySet<number>, still = false): string[] {
      clock += dt;
      const j = log(), out: string[] = [];
      for (const im of all) im.count = 0;
      for (const p of set.all) {
        const off = Math.hypot(p.x - me.x, p.z - me.z);
        if (!open.has(p.n) || off > (p.kind === "fire" && marked(j, p) ? 600 : SEEN[p.kind])) continue; // a lit fire shows from farther
        const y = Math.max(0, groundY(p.x, p.z)), yaw = yawOf(p.id), on = marked(j, p);
        if (p.kind === "tape") { put(stumps, p.x, y - 0.05, p.z, yaw, 1.25, 0.9); if (!on) put(tapes, p.x, y + 1.35 + Math.sin(clock * 2 + yaw) * 0.08, p.z, yaw + clock * 0.6); }
        else if (p.kind === "fire") {
          put(fires, p.x, y, p.z, yaw);
          if (on) { const s = Math.sin(clock * 9 + yaw); put(flames, p.x, y + 0.12, p.z, yaw + s * 0.15, 1.1 + s * 0.08, 1.45 + Math.sin(clock * 7 + yaw * 2) * 0.22); put(glows, p.x, y + 0.14, p.z, 0, 5 + s * 0.3); }
        } else if (p.kind === "board" && !door) { put(sheds, p.x, y, p.z, yaw); put(corks, p.x, y, p.z, yaw); }
        else if (p.kind === "board") { for (const f of frontsOf(p.n)) put(f, p.x, y - 0.15, p.z, yaw); }
        else if (p.kind === "cave") { const land = REGIONS[p.n - 1]; mouths.setColorAt(mouths.count, (land && STONE[land.biome]) ?? plain); put(mouths, p.x, y - 0.4, p.z, yaw); put(throats, p.x, y - 0.4, p.z, yaw); }
        else if (p.kind === "cabin") { put(cabins, p.x, y, p.z, yaw); put(doors, p.x, y, p.z, yaw); put(panes, p.x, y, p.z, yaw); }
        else { put(off < CLOSE ? masts : farMasts, p.x, y, p.z, yaw); put(lamps, p.x, y + MAST_LAMP, p.z); }
      }
      // The next sign of each contract you took here: a wisp bobbing over the spot, seen from a way off.
      for (const c of nextClues(j, set.region(me), set.hunts)) {
        const y = Math.max(0, groundY(c.at.x, c.at.z)), s = 1 + Math.sin(clock * 3 + c.i) * 0.15;
        put(wisps, c.at.x, y + 2.2 + Math.sin(clock * 1.7 + c.i) * 0.3, c.at.z, clock * 0.8, s, s * 1.6);
      }
      // The case's signs on the trail (src/cases.ts): the same wisp, lower and quicker.
      for (const [i, p] of caseSigns().entries()) if (Math.hypot(p.x - me.x, p.z - me.z) < DRAW_R) put(wisps, p.x, Math.max(0, groundY(p.x, p.z)) + 1.5 + Math.sin(clock * 2.6 + i) * 0.2, p.z, clock * 1.4, 0.8, 1);
      for (const im of all) im.instanceMatrix.needsUpdate = true;
      if (mouths.instanceColor) mouths.instanceColor.needsUpdate = true;
      if (!j || still) return out;
      // Walking up to a tape or a fire.
      for (const p of arrive(me, reached, set.near(me))) {
        if ((p.kind === "board" || p.kind === "cave") && door) { door(p); continue; }
        const first = !marked(j, p), line = hooks?.reach(p, first);
        if (line) out.push(`${icon(p.kind === "tape" ? "clapperboard" : p.kind === "cabin" ? "house" : "flame")}${esc(line)}`);
      }
      // Standing at a contract's next sign.
      for (const t of track(j, me, set.region(me), set.hunts)) {
        hooks?.sign?.(t.hunt, t.sign, t.last);
        out.push(`${icon("footprints")}${esc(t.sign)}.${t.last ? ` ${esc(t.hunt.title)} is close.` : ""}`);
      }
      // A landmark on screen, near enough to read, is found.
      for (const p of set.near(me)) {
        if (p.kind !== "landmark" || marked(j, p) || Math.hypot(p.x - me.x, p.z - me.z) > SEE_R) continue;
        // In front of the camera and inside the screen, with a margin.
        const v = at.set(p.x, groundY(p.x, p.z) + 14, p.z).applyMatrix4(camera.matrixWorldInverse), ahead = v.z < 0;
        v.applyMatrix4(camera.projectionMatrix);
        if (ahead && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95) { hooks?.sight(p); out.push(`${icon("binoculars")}Found ${esc(p.name)}`); }
      }
      return out;
    },
    /** Stand at a fire already: it doesn't rest you again until you have walked away. */
    stand(p: Poi) { reached.add(p.id); },
    /** Marks the places on the map: `px` metres to pixels, `explored(x, z)` whether that ground is on the map. Landmarks show only once seen. */
    marks(ctx: CanvasRenderingContext2D, px: number, open: ReadonlySet<number>, explored: (x: number, z: number) => boolean) {
      const j = log();
      for (const p of ALL) {
        const on = marked(j, p);
        if (!open.has(p.n) || !(on || (p.kind !== "landmark" && explored(p.x, p.z)))) continue;
        const x = p.x * px, y = p.z * px, r = on ? 3.4 : 1.8;
        ctx.globalAlpha = on ? 1 : 0.55; ctx.fillStyle = p.kind === "fire" ? "#ff9a2e" : p.kind === "tape" ? "#f2e27a" : p.kind === "board" ? "#c89b5e" : p.kind === "cabin" ? "#b07a4e" : p.kind === "cave" ? "#6a6258" : "#ffffff"; ctx.strokeStyle = "#1d3a52"; ctx.lineWidth = 0.8;
        ctx.beginPath();
        if (p.kind === "fire") ctx.arc(x, y, r, 0, Math.PI * 2);
        else if (p.kind === "tape") ctx.rect(x - r, y - r, r * 2, r * 2);
        else if (p.kind === "cabin") { ctx.moveTo(x, y - r - 1); ctx.lineTo(x + r, y - 0.5); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.lineTo(x - r, y - 0.5); ctx.closePath(); }
        else if (p.kind === "board") { ctx.moveTo(x, y - r - 0.8); ctx.lineTo(x + r + 0.8, y); ctx.lineTo(x, y + r + 0.8); ctx.lineTo(x - r - 0.8, y); ctx.closePath(); }
        else { ctx.moveTo(x, y - r - 0.8); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); }
        ctx.fill(); if (on) ctx.stroke();
      }
      // The next sign of each contract under way: a ring to walk to.
      ctx.strokeStyle = "#e8f4ff"; ctx.lineWidth = 1.4;
      for (const n of open) for (const c of nextClues(j, n)) { ctx.beginPath(); ctx.arc(c.at.x * px, c.at.z * px, 4, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    },
    /** The lit fire nearest world point (x, z) within `r` metres: what a tap on the big map travels to. */
    fireAt(x: number, z: number, r: number): Poi | undefined {
      const j = log();
      let best: Poi | undefined, d = r;
      for (const p of ALL) if (p.kind === "fire" && marked(j, p) && Math.hypot(p.x - x, p.z - z) < d) { best = p; d = Math.hypot(p.x - x, p.z - z); }
      return best;
    },
    /** Region n's places for an agent: where each is, and whether it is found, lit or seen. */
    state(n: number) {
      const j = log();
      return (POIS.get(n) ?? []).map((p) => ({ id: p.id, kind: p.kind, name: p.name, section: p.k + 1, x: p.x, z: p.z, done: marked(j, p) }));
    },
    /** Region n's contracts for an agent: the board, the creature, its stage (null untaken, 0-3 signs read, 4 closed), the next sign and the lair. */
    hunts(n: number) {
      const j = log();
      return huntsIn(n).map((h) => {
        const st = j?.hunts?.[h.id] ?? null, next = st !== null && st < h.clues.length ? h.clues[st]!.at : null;
        return { id: h.id, title: h.title, creature: h.creature, level: h.level, board: h.board, stage: st, next, lair: h.lair };
      });
    },
  };
}
export type PoiView = ReturnType<typeof poiView>;
