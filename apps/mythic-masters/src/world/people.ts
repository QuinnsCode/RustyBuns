// The people of the towns, the lodges and the cities (#7596, #8225): the shared human (@rustybuns/models/human) in this
// game's house look, a storybook figure with a big head and big hands, dressed for what they do. A person is one mesh,
// and one more for what they carry. Far off they are drawn with a fifth of the triangles, so a street of twenty holds
// its frame.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import type { Act } from "./city-life.ts";
import { BUILDS, hasBody, human, keepBody, type Ask, type Body, type BoneName, type Build, type Human, type Outfit, type Palette } from "@rustybuns/models/human";
import { bearerModel } from "./bearer.ts";
import type { Story } from "./road-clothes.ts";
import { storyBody, storyCloth, storyMade } from "./story-folk.ts";

/** The player's figure at rest, once it is loaded: `null` if it can't be. */
let rest: THREE.Object3D | null | undefined;
/** What they carry or wear over their clothes. */
type Kit = "apron" | "bag" | "book" | "rod" | "tails" | "lantern";
interface Look { build: Build; outfit: Outfit; palette: Palette; kit?: Kit; child?: boolean; /** Drawn as the player is, in these clothes (story-folk.ts). */ story?: Story }

const SKINS = ["#f0c8a4", "#d9a077", "#c68a5e", "#a86c44", "#8a5636", "#6a4028"], HAIR = ["#2a1b12", "#4a2e1a", "#6b4426", "#a8703a", "#8a8480", "#c9c2b8", "#1a1614", "#7a3420"], GREY = ["#8a8480", "#c9c2b8"];
const COATS = ["#b0523a", "#3f6a78", "#6a7a4a", "#c08a3e", "#7a4a6a", "#4a5a8a", "#8a7a5e", "#a83a4a"], LEGS = ["#3b3f4a", "#5a4632", "#46503e", "#2e3440", "#6a5a48"];
const pick = <T>(r: () => number, l: readonly T[]) => l[Math.floor(r() * l.length)]!;
const dark = (c: string, k = 0.28) => `#${new THREE.Color(c).lerp(new THREE.Color("#000"), k).getHexString()}`;
const cloth = (top: string, bottom: string): Palette => ({ top, topDark: dark(top), trim: dark(top, 0.45), bottom, bottomDark: dark(bottom) });
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** Someone you might pass in the street, from a seed: the same seed, the same person. */
function anyone(seed: number): Look {
  const r = mulberry32(seed * 6151 + 29), skin = pick(r, SKINS), hair = pick(r, HAIR);
  const builds = ["average", "slender", "curvy", "heavy", "pear", "lanky", "stocky", "strong"] as const;
  return {
    build: BUILDS[pick(r, builds)],
    outfit: { top: pick(r, ["shirt", "shirt", "tee", "puffer"] as const), hair: pick(r, ["short", "curly", "long", "long", "short"] as const), hat: pick(r, ["none", "none", "cap", "beanie", "bucket"] as const) },
    palette: { ...cloth(pick(r, COATS), pick(r, LEGS)), skin, lips: dark(skin, 0.25), hair, brow: dark(hair), hat: pick(r, COATS), hatDark: "#3a3430" },
  };
}
/** What each role wears over a face of their own. `coat` is the top's colour where the place gives one. */
function dressed(role: string, seed: number, coat?: number): Look {
  const a = anyone(seed), over = (o: Partial<Look> & { hat?: Outfit["hat"]; top?: Outfit["top"] }, p: Palette): Look => ({ ...a, ...o, outfit: { ...a.outfit, hat: o.hat ?? "none", top: o.top ?? "shirt" }, palette: { ...a.palette, ...p } });
  const c = coat === undefined ? undefined : hex(coat);
  switch (role) {
    case "doctor": return over({ kit: "bag" }, cloth("#efece2", "#4a5260"));
    case "editor": case "clerk": return over({ kit: "book", hat: "cap" }, { ...cloth(c ?? "#c79a3e", "#3a3a40"), hat: "#3f5a4a", hatDark: "#2a3e34" });
    case "barkeep": case "cook": case "trade": return over({ kit: "apron" }, cloth(c ?? "#a8483a", "#3a3430"));
    case "fisher": return over({ kit: "rod", hat: "bucket", top: "puffer" }, { ...cloth("#dba62e", "#46503e"), hat: "#b8862a", hatDark: "#8a641e", boot: "#2f4a3a" });
    case "kid": return over({ child: true, top: "tee", build: { ...BUILDS.petite, height: 1.24, bust: 0, legs: -0.35 } }, { ...cloth(pick(mulberry32(seed), ["#d8503a", "#3a8aa0", "#e0a030", "#6a9a4a"]), "#4a5a78"), ...(GREY.includes(a.palette.hair ?? "") ? { hair: HAIR[0]!, brow: dark(HAIR[0]!) } : {}) });
    // the factions (rivals-view.ts): a grey suit, a white coat with a clipboard, a brown coat and boots; and the Frog Watch, in waders
    case "office": return over({ kit: "bag" }, { ...cloth("#7d828c", "#5a5f69"), trim: "#22252b", boot: "#1c1c20" });
    case "institute": return over({ kit: "book", top: "puffer" }, cloth("#e9ecee", "#5a6470"));
    case "lamplighters": return over({ hat: "cap", top: "puffer" }, { ...cloth("#8a5a2e", "#4a3a2a"), hat: "#4a3420", hatDark: "#33241a" });
    case "frogwatch": return over({ hat: "bucket" }, { ...cloth(c ?? "#5a6a58", "#3f6a2e"), hat: "#6f7a4a", hatDark: "#4c5432", boot: "#2c4a20" });
    case "stranger": return over({ kit: "tails", hat: "campaign", top: "puffer", build: BUILDS.lanky }, { ...cloth("#2c2a30", "#1e1e22"), hat: "#26242a", hatDark: "#17161a", band: "#7a2a2a" });
    default: return c ? over({}, cloth(c, "#3e3a38")) : a;
  }
}

/** A person's kit, hung on a bone: its parts merged, each point in its part's colour. */
function kitOf(k: Kit): { bone: BoneName; geo: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number) => {
    const n = g.getAttribute("position").count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3)); parts.push(g.index ? g.toNonIndexed() : g);
  };
  let bone: BoneName = "hips";
  if (k === "apron") {
    // a skirt round the front half, its ties at the back
    add(new THREE.CylinderGeometry(0.2, 0.27, 0.5, 14, 1, true, -1.25, 2.5).scale(1, 1, 0.92).translate(0, -0.14, 0.01), 0xe8e0cc);
    add(new THREE.TorusGeometry(0.2, 0.014, 5, 18).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.1, 0), 0xb8ac90);
    add(new THREE.BoxGeometry(0.16, 0.1, 0.012).translate(0, -0.1, 0.25), 0xcfc4a8);
  } else if (k === "tails") {
    add(new THREE.CylinderGeometry(0.2, 0.31, 0.72, 16, 1, true, 0.35, Math.PI * 2 - 0.7).scale(1, 1, 0.9).translate(0, -0.26, 0), 0x2c2a30);
  } else if (k === "bag") {
    bone = "handL";
    add(new THREE.BoxGeometry(0.12, 0.2, 0.3).translate(0, -0.3, 0.02), 0x5a3420);
    add(new THREE.BoxGeometry(0.13, 0.03, 0.31).translate(0, -0.21, 0.02), 0x3a2014);
    add(new THREE.TorusGeometry(0.07, 0.012, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.19, 0.02), 0x3a2014);
  } else if (k === "book") {
    bone = "handL";
    add(new THREE.BoxGeometry(0.03, 0.24, 0.18).translate(0.01, -0.1, 0.05), 0x8a3a2e);
    add(new THREE.BoxGeometry(0.02, 0.22, 0.165).translate(0.012, -0.1, 0.058), 0xf0e8d4);
  } else if (k === "rod") {
    bone = "handR";
    add(new THREE.CylinderGeometry(0.008, 0.018, 2.4, 6).rotateX(0.5).translate(0, 0.75, 0.55), 0x7a5230);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10).rotateZ(Math.PI / 2).translate(0, -0.02, 0.12), 0x9aa0a4);
  } else {
    bone = "handR";
    add(new THREE.BoxGeometry(0.12, 0.2, 0.12).translate(0, -0.24, 0), 0xffc860);
    add(new THREE.BoxGeometry(0.15, 0.03, 0.15).translate(0, -0.13, 0), 0x2a2622);
    add(new THREE.BoxGeometry(0.15, 0.03, 0.15).translate(0, -0.35, 0), 0x2a2622);
  }
  return { bone, geo: mergeGeometries(parts.map((g) => { g.deleteAttribute("uv"); return g; }))! };
}
const kits = new Map<Kit, ReturnType<typeof kitOf>>();
let kitMat: THREE.MeshStandardMaterial | null = null, glowMat: THREE.MeshBasicMaterial | null = null;

/** The mesh with its points gathered `cell` metres at a time: a body forty metres off, for a fraction of the triangles.
 *  The points are the same, only fewer are joined up, so the colours and the bones still fit. */
const lites = new WeakMap<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, THREE.BufferAttribute>();
export function lite(geo: THREE.BufferGeometry, cell = 0.036): THREE.BufferGeometry {
  const pos = geo.getAttribute("position"), out = new THREE.BufferGeometry();
  let index = lites.get(pos);
  if (!index) {
    const skin = geo.getAttribute("skinIndex"), first = new Map<string, number>(), to = new Uint32Array(pos.count), was = geo.index!, tri: number[] = [];
    // the head keeps finer cells: it is what you look at
    for (let i = 0; i < pos.count; i++) {
      const s = skin.getX(i) === 4 ? cell * 0.55 : cell, key = `${skin.getX(i)}:${Math.round(pos.getX(i) / s)}:${Math.round(pos.getY(i) / s)}:${Math.round(pos.getZ(i) / s)}`;
      const at = first.get(key); if (at === undefined) first.set(key, i);
      to[i] = at ?? i;
    }
    for (let i = 0; i < was.count; i += 3) { const a = to[was.getX(i)]!, b = to[was.getX(i + 1)]!, c = to[was.getX(i + 2)]!; if (a !== b && b !== c && c !== a) tri.push(a, b, c); }
    lites.set(pos, (index = new THREE.BufferAttribute(Uint32Array.from(tri), 1)));
  }
  for (const name of Object.keys(geo.attributes)) out.setAttribute(name, geo.getAttribute(name));
  return out.setIndex(index);
}

const NEAR = 7, FAR = 34, GONE = 64; // metres: every triangle inside the first; past the second a pose every third frame and nothing in their hands but a light; past the last not drawn
export interface Folk {
  root: THREE.Group;
  /** To hang things on: a hat on the head, a cup in a hand. */
  bones: Human["bones"];
  /** Stands or walks them at `at`, facing `yaw`, `off` metres from the camera. */
  update(dt: number, at: { x: number; y: number; z: number; yaw: number; speed: number; /** What their hands are at (city-life.ts). */ act?: Act; /** Has the last word on the pose, `t` seconds into their day. */ then?: (h: Human, t: number) => void }, off: number): void;
  dispose(): void;
}
const turned = new THREE.Euler();
/** Puts one arm where it is wanted: how far forward it is raised, how far bent, how far out, and how far the forearm turns in across the body. */
export function armTo(h: Human, side: "L" | "R", up: number, bend: number, out = 0, inward = -0.2) {
  const s = side === "L" ? 1 : -1;
  h.bones[`arm${side}`].quaternion.setFromEuler(turned.set(-up, 0, (0.12 + out) * s, "ZXY")); h.bones[`fore${side}`].quaternion.setFromEuler(turned.set(-bend, -inward * s, 0, "YXZ"));
}
/** Puts both arms to the work, `t` seconds into it. */
function work(h: Human, act: Act, t: number) {
  const arm = (side: "L" | "R", up: number, bend: number, out = 0) => armTo(h, side, up, bend, out);
  const s = Math.sin(t * 5);
  if (act === "saw") { arm("R", 0.75 + 0.35 * s, 0.75 - 0.35 * s); arm("L", 0.95, 0.35); }
  else if (act === "hammer") { const k = Math.max(0, Math.sin(t * 6)); arm("R", 0.8 + 0.9 * k, 0.6 + 0.8 * k); arm("L", 0.95, 0.4); }
  else if (act === "stir") { arm("R", 0.95 + 0.12 * Math.sin(t * 2.6), 0.55, 0.14 * Math.cos(t * 2.6)); arm("L", 0.3, 1.1, 0.25); }
  else if (act === "reach") { arm("R", 2.45 + 0.16 * Math.sin(t * 3), 0.3); arm("L", 1.35, 0.7); }
  else if (act === "mend") { arm("R", 0.8 + 0.08 * Math.sin(t * 4), 1.05 + 0.16 * Math.sin(t * 7)); arm("L", 0.8, 1.05 + 0.06 * Math.sin(t * 4 + 2)); }
  else if (act === "shovel") { const k = 0.5 + 0.5 * Math.sin(t * 2.4); arm("R", 0.45 + 0.75 * k, 0.5); arm("L", 0.7 + 0.75 * k, 0.35, -0.1); }
}
const STOOP: Partial<Record<Act, number>> = { saw: 0.25, hammer: 0.15, stir: 0.1, mend: 0.2, shovel: 0.35 }; // how far they bend to it
let sculptor: Worker | null = null, alone = typeof Worker === "undefined";
const asked = new Set<string>();
/** `folk`, once their body is sculpted: until then nobody, and a worker is at it. Without workers (none here, or it broke), at once. */
export const folkSoon = (role: string, seed: number, o: { coat?: number; lantern?: boolean } = {}) => figureSoon(dressed(role, seed, o.coat), seed, o.lantern);
/** Somebody in the player's own style, in these clothes; if the player's figure can't be had, a plain person in the same colours. */
export function storySoon(build: Build, story: Story, seed: number, kit?: "rod"): Folk | undefined {
  const { coat, trousers, skin, hair } = story.person;
  return figureSoon({ build, outfit: { top: "shirt", hair: "short", hat: "none" }, palette: { ...cloth(hex(coat), hex(trousers)), skin: hex(skin), hair: hex(hair) }, story, ...(kit && { kit }) }, seed);
}
function figureSoon(look: Look, seed: number, lantern = false): Folk | undefined {
  if (look.story && rest === undefined) { void bearerModel().then((m) => { rest = m?.scene ?? null; }); return undefined; }
  const { build, outfit } = look, ask: Ask = { build, outfit, seed };
  if (alone || hasBody(ask)) return look.story && rest && !storyMade(rest, look.story, () => human(build, outfit, look.palette, seed)) ? undefined : figure(look, seed, lantern);
  const key = JSON.stringify(ask);
  if (asked.has(key)) return undefined;
  if (!sculptor) { sculptor = new Worker(new URL("./people-worker.ts", import.meta.url), { type: "module" }); sculptor.onmessage = (e: MessageEvent<Body>) => keepBody(e.data); sculptor.onerror = () => { alone = true; }; }
  asked.add(key); sculptor.postMessage(ask);
  return undefined;
}
/** Someone who walks into `into` as soon as they are sculpted. */
export function folkInto(into: THREE.Object3D, role: string, seed: number, o: { coat?: number; lantern?: boolean } = {}): Pick<Folk, "update" | "dispose"> {
  let f: Folk | undefined;
  const come = () => { if (!f && (f = folkSoon(role, seed, o))) into.add(f.root); return f; };
  come();
  return { update(dt, at, off) { come()?.update(dt, at, off); }, dispose() { f?.dispose(); } };
}
/** A person: `role` picks the clothes ("doctor", "cook"; anything else is a passer-by), `seed` who they are. */
export const folk = (role: string, seed: number, o: { coat?: number; lantern?: boolean } = {}) => figure(dressed(role, seed, o.coat), seed, o.lantern);
function figure(look: Look, seed: number, lantern = false): Folk {
  const h: Human = human(look.build, look.outfit, look.palette, seed), story = look.story && rest ? storyBody(rest, look.story, h) : undefined;
  if (story) { h.mesh.geometry = story; h.mesh.material = storyCloth(); }
  const full = h.mesh.geometry, less = lite(full);
  h.bones.head.scale.setScalar(look.child ? 1.42 : 1.24); h.bones.handL.scale.setScalar(1.18); h.bones.handR.scale.setScalar(1.18);
  h.bones.footL.scale.setScalar(1.12); h.bones.footR.scale.setScalar(1.12);
  h.mesh.frustumCulled = true; h.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3); h.mesh.castShadow = false; // a patch underfoot instead: a shadow would draw them all twice
  const carried = lantern ? "lantern" : look.kit;
  let held: THREE.Mesh | null = null;
  if (carried) {
    let k = kits.get(carried); if (!k) kits.set(carried, (k = kitOf(carried)));
    const m = new THREE.Mesh(k.geo, carried === "lantern" ? (glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true })) : (kitMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })));
    h.bones[k.bone].add(m); if (carried !== "lantern") held = m;
  }
  let turn = NaN, frame = seed % 3, owed = 0, worked = seed * 1.7;
  h.pose({ speed: 0 }, 0.016);
  return {
    root: h.root, bones: h.bones,
    update(dt, at, off) {
      h.root.position.set(at.x, at.y, at.z);
      if (Number.isNaN(turn)) turn = at.yaw;
      turn += Math.atan2(Math.sin(at.yaw - turn), Math.cos(at.yaw - turn)) * Math.min(1, dt * 6);
      h.root.rotation.y = turn;
      h.mesh.geometry = off < NEAR ? full : less;
      h.root.visible = off < GONE; if (held) held.visible = off < FAR;
      owed += dt;
      // past the second a pose every third frame; someone stood in one place sooner than that
      const every = off > FAR ? 3 : at.act && off > 10 ? (at.act === "wait" ? 4 : 2) : 1;
      if (++frame % every) return;
      worked += owed;
      const stoop = at.act && STOOP[at.act];
      h.pose({ speed: at.speed, ...(stoop ? { crouch: stoop, pitch: -0.35 } : at.act === "reach" ? { pitch: 0.5 } : {}) }, Math.min(owed, 0.1)); owed = 0;
      if (at.act && at.act !== "wait") work(h, at.act, worked);
      at.then?.(h, worked);
    },
    dispose() { h.root.removeFromParent(); less.dispose(); h.mesh.geometry = full; h.dispose(); },
  };
}
