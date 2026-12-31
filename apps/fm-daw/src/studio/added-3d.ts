// What the room has added to it (addables.ts), drawn: each thing's 3D model, or a screen on a stand with the app's
// name on it. Every model is built from the gear the rooms already stand (props, the keys and bass synths, the kit,
// the decks, the half stack, a club stack), at the thing's place, its front (+z here) turned to whoever added it.
import * as THREE from "three";
import { drumKit } from "@rustybuns/models/drums";
import { gear, STOMP_SIZE, stompbox, stompLook } from "@rustybuns/models/gear";
import { boxOf, PEDAL_H, PEDAL_W, type Board } from "../amp/pedals.ts";
import type { StackDevice } from "../stack.ts";
import { ADDABLES, type Added } from "./addables.ts";
import { bassSynth, keysSynth } from "./gear-models.ts";
import { isSurface, surface } from "./look.ts";
import { EURO_WALL, eurorackWall } from "./eurorack-wall.ts";
import { clubStack } from "./open-air.ts";
import { prop } from "./props.ts";
import type { Prop, Spot } from "./room.ts";
import { sourceModel } from "./source-models.ts";

/** A screen's panel, metres, and the height of its middle. */
export const SCREEN = { w: 1.3, h: 0.75, y: 1.45 } as const;
/** A video screen's picture, metres, and the height of its middle: on a stand, or wall-size on two legs (#7569). */
export const VIDEO_SIZE = { stand: { w: 1.6, h: 0.9, y: 1.5 }, wall: { w: 3.2, h: 1.8, y: 1.6 } } as const;
/** The name a video screen's picture mesh goes by: video-screen.ts lays its video on it. */
export const VIDEO_FACE = "video-face";

/** A prop with its front toward +z, at the model's middle. */
const front = (p: Omit<Prop, "at" | "yaw">, x = 0, z = 0): THREE.Group => prop({ ...p, at: [x, z], yaw: Math.PI }, surface);
/** A seat-shaped spot for the synth models: they stand on its thing with their keys toward +z. */
const seatOf = (id: string, w: number, h: number): Spot => ({ id, kind: "keys", label: id, at: [0, 0], yaw: 0, thing: { w, d: 0.45, h, ahead: 0, color: "#16191c" } });
/** A table the small boxes stand on. */
const table = (w: number) => front({ kind: "table", w, d: 0.6, h: 0.78, color: "#2a2420" });

/** The most pedals drawn on a placed board: past it the rest are heard, not seen. */
const PEDALS_DRAWN = 40;
/** A pedalboard on the floor: its own pedals in their colours, where you put them, drawn half as big again to find it across a room. */
function pedalboard(b: Board): THREE.Group {
  const g = new THREE.Group(), [w, h, d] = STOMP_SIZE, px = w / PEDAL_W, pz = d / PEDAL_H, pedals = b.pedals.slice(0, PEDALS_DRAWN);
  /** Each pedal's place from the middle of them all, and how far they reach across it. */
  const spread = (at: number[]) => { const lo = Math.min(...at), hi = Math.max(...at); return { at: at.map((v) => v - (lo + hi) / 2), reach: at.length ? hi - lo : 0 }; };
  const across = spread(pedals.map((p) => p.x * px)), down = spread(pedals.map((p) => p.y * pz));
  const wide = Math.max(0.4, across.reach + w + 0.05), deep = down.reach + d + 0.05;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.03, deep), surface("tolex", "#1b1c1f"));
  plank.position.y = 0.015; plank.castShadow = plank.receiveShadow = true;
  g.add(plank);
  pedals.forEach((p, i) => {
    const s = stompbox(STOMP_SIZE, { look: stompLook(boxOf(p).color) });
    s.position.set(across.at[i]!, 0.03, down.at[i]!);
    g.add(s);
  });
  g.scale.setScalar(Math.min(1.5, 1.15 / wide, 0.6 / deep));
  return g;
}
/** How big each cab stands beside a 4x12, [across, up]. */
const CAB_SCALE = { "1x12": [0.72, 0.62], "2x12": [1, 0.62], "4x12": [1, 1] } as const;
/** A saved setup: its amp's head on its cab, with any board in its loop on the floor in front; or its pedalboard alone. */
function setupModel(d: StackDevice): THREE.Group {
  const g = new THREE.Group();
  if (d.kind === "pedals") { g.add(pedalboard(d.board)); return g; }
  if (d.kind === "web") return g;
  const cab = gear("cab-4x12"), head = gear("amp-head"), [x, y] = CAB_SCALE[d.amp.cab];
  cab.scale.set(x, y, 1); cab.position.z = -0.1;
  head.scale.setScalar(x); head.position.set(0, 0.755 * y, -0.1);
  g.add(cab, head);
  (d.inside ?? []).flatMap((i) => (i.kind === "pedals" ? [i.board] : [])).slice(0, 2).forEach((b, i) => { const p = pedalboard(b); p.position.set(0, 0, 0.3 + i * 0.4); g.add(p); });
  return g;
}

function model(a: Added): THREE.Group {
  const g = new THREE.Group(), add = (o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.add(new THREE.Vector3(x, y, z)); g.add(o); return o; }; // from where it stands: a prop has its own height and side
  switch (a.id) {
    case "drum-machine": add(table(0.9)); add(front({ kind: "drumMachine", w: 0.56, d: 0.3, h: 0.08, y: 0.8, color: "#8c8f90", seed: 35 })); break;
    case "sampler": add(table(0.9)); add(front({ kind: "sampler", w: 0.5, d: 0.35, h: 0.1, y: 0.8, color: "#8a8478", seed: 36 })); break;
    case "keys": add(keysSynth(seatOf(a.key, 1.2, 0.82)).synth.group); break;
    case "bass-synth": add(bassSynth(seatOf(a.key, 0.7, 0.9)).synth.group); break;
    case "kit": add(drumKit({ shell: "#b23a2e", quality: "low", studio: false }).group); break;
    case "decks": {
      add(front({ kind: "table", w: 1.5, d: 0.7, h: 0.92, color: "#2a2420" }));
      add(gear("mixer-club-4"), 0, 0.95, 0.1);
      for (const side of [-1, 1]) add(gear("deck-cd"), side * 0.35, 0.95, 0.08);
      break;
    }
    case "speaker-stack": add(clubStack([0, 0], 0)); break;
    case "amp-pedals": add(a.setup ? setupModel(a.setup.device) : sourceModel({ id: a.key, kind: "guitar", label: "", at: [0, 0], yaw: 0, thing: { w: 1.2, d: 0.6, h: 1.2, ahead: 0, color: "#1b1c1f" } })); break;
    case "synth-wall": {
      add(front({ kind: "rack", w: 1.0, d: 0.5, h: 1.1, color: "#2a2c30", seed: 41 }));
      add(front({ kind: "modular", w: 0.84, d: 0.16, h: 0.3, y: 1.15, color: "#5a3a22", seed: 37 }));
      break;
    }
    case "mixing-desk": add(front({ kind: "console", w: 1.8, d: 0.8, h: 0.3, y: 0.8, color: "#5a3a22", seed: 31 })); add(table(1.9)); break;
    case "monitors": for (const side of [-1, 1]) add(front({ kind: "monitor", w: 0.45, d: 0.4, h: 1.3, color: "#1e1f22" }, side * 0.7)); break;
    case "mic": add(front({ kind: "micStand", w: 0.3, d: 0.6, h: 1.6, color: "#c8c8cc" })); break;
    case "eurorack-wall": add(eurorackWall()); break;
    case "video-screen": case "video-wall": add(videoScreen(ADDABLES[a.id].video ?? "stand")); break;
    case "cameras-lights": {
      add(front({ kind: "camera", w: 0.8, d: 0.8, h: 1.45, color: "#6a6e74", seed: 7 }, -0.5));
      add(front({ kind: "lamp", w: 0.4, d: 0.4, h: 1.8, color: "#2a2420" }, 0.6));
      break;
    }
    default: add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), surface("tolex", "#2a2c30")), 0, 0.3, 0);
  }
  return g;
}

/** The app's name on a screen: graphite, the app's name in white, a gold bar and "Click to open" (or `sub`) under it. */
function screenFace(name: string, sub = "Click to open"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 296;
  const x = c.getContext("2d");
  if (x) {
    x.fillStyle = "#1d1f22"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#ffb000"; x.fillRect(48, 178, 120, 8);
    x.fillStyle = "#f4f1ec"; x.font = "700 64px system-ui, sans-serif"; x.textBaseline = "alphabetic";
    x.fillText(name, 48, 150, c.width - 96);
    x.fillStyle = "#9aa0a6"; x.font = "500 30px system-ui, sans-serif";
    x.fillText(sub, 48, 236, c.width - 96);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A video screen: a bezel and its picture (VIDEO_FACE) on a pole, or on two legs when it's wall-size. */
function videoScreen(size: keyof typeof VIDEO_SIZE): THREE.Group {
  const g = new THREE.Group(), steel = surface("steel", "#1b1c1f"), { w, h, y } = VIDEO_SIZE[size];
  for (const x of size === "wall" ? [-w / 2 + 0.2, w / 2 - 0.2] : [0]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 24), steel);
    base.position.set(x, 0.02, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, y, 10), steel);
    pole.position.set(x, y / 2, -0.04);
    g.add(base, pole);
  }
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), steel);
  bezel.position.set(0, y, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: screenFace("Video", "Click to pick a video"), toneMapped: false }));
  face.name = VIDEO_FACE;
  face.position.set(0, y, 0.032);
  g.add(bezel, face);
  return g;
}

function screen(a: Added): THREE.Group {
  const g = new THREE.Group(), app = ADDABLES[a.id].app, steel = surface("steel", "#1b1c1f");
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 24), steel);
  base.position.y = 0.02;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, SCREEN.y, 10), steel);
  pole.position.y = SCREEN.y / 2;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w + 0.06, SCREEN.h + 0.06, 0.05), steel);
  bezel.position.set(0, SCREEN.y, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: screenFace(app?.name ?? ADDABLES[a.id].name), toneMapped: false }));
  face.position.set(0, SCREEN.y, 0.027);
  g.add(base, pole, bezel, face);
  return g;
}

/** One added thing, standing where it was put. */
export function addedThing(a: Added): THREE.Group {
  const g = a.form === "app" ? screen(a) : model(a);
  g.position.set(a.at[0], a.y ?? 0, a.at[1]);
  g.rotation.y = a.yaw;
  g.userData.added = a.key;
  return g;
}

/** Let go of a thing's shapes, pictures and materials; the room's shared surfaces (look.ts) stay, other gear wears them. */
export function dropAdded(thing: THREE.Object3D) {
  thing.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (isSurface(m)) continue;
      if (m instanceof THREE.MeshBasicMaterial) m.map?.dispose();
      m.dispose();
    }
  });
}

/** Where a screen's middle (or the middle of a 3D thing a click opens) stands in the room, to see whether a tap or the crosshair lands on it. */
export function screenMiddle(a: Added): THREE.Vector3 {
  const v = ADDABLES[a.id].video, y = v ? VIDEO_SIZE[v].y : a.form === "3d" && ADDABLES[a.id].opens ? EURO_WALL.middle : SCREEN.y;
  return new THREE.Vector3(a.at[0], y + (a.y ?? 0), a.at[1]);
}
