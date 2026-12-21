// Everything the Stage Builder's Add piece shop (piece-shop.ts) sells: walls and booths, instruments, furniture, speakers and
// materials, each with its shelf, what it is, the tool that puts it down (page.ts) and the model it's drawn from, the
// builder's own, so the picture is what lands on the floor.
import * as THREE from "three";
import { DECOR, DECOR_KINDS, newSpot, OUTDOOR_DECOR, type DecorKind } from "./builder.ts";
import { propMat, spotModel, wallLook } from "./build-view.ts";
import { metreUV, surface } from "./look.ts";
import { paStack } from "./open-air.ts";
import { rigStacks, roomRig } from "./pa-room.ts";
import { prop } from "./props.ts";
import type { SpotKind, StudioDef } from "./room.ts";
import { MATERIAL_IDS, MATERIALS, type Material } from "./sound.ts";

export const SHELVES = { build: "Build", play: "Instruments", furnish: "Furniture", sound: "Speakers", paint: "Materials" } as const;
export type Shelf = keyof typeof SHELVES;
export const SHELF_IDS = ["build", "play", "furnish", "sound", "paint"] as const satisfies readonly Shelf[];

/** What a piece puts in your hand: a tool, and which seat, decor or material it holds. */
export type Hold = { tool: "wall" | "door" | "window" | "booth" | "pa" } | { tool: "place"; kind: SpotKind } | { tool: "decor"; kind: DecorKind } | { tool: "paint"; material: Material };
export interface PieceFor { id: string; shelf: Shelf; name: string; say: string; how: string; hold: Hold; model(room: StudioDef): THREE.Object3D; outdoor?: true }

/** The seats' names on their own (the blueprint, the catalog strip), and in the order the shop shows them. */
export const NAMES: Record<SpotKind, string> = { keys: "keys", drums: "kit", bass: "bass synth", desk: "master console", booth: "mic", couch: "couch", dj: "decks", piano: "piano", guitar: "guitar rig", aux: "aux in", rack: "plugin rack" };
export const SEATS: readonly SpotKind[] = ["keys", "drums", "bass", "piano", "guitar", "aux", "rack", "dj", "desk", "booth", "couch"];
export const DECOR_NAMES: Record<DecorKind, string> = { shelf: "shelf", lamp: "lamp", plant: "plant", rug: "rug", rack: "rack", piano: "grand piano", micStand: "mic stand", table: "table", cabinet: "cabinet", books: "books", drumMachine: "drum machine", modular: "modular", monitor: "monitor", wedge: "floor wedge", riser: "stage riser", van: "camper van", firePit: "fire pit" };

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const SEAT_SAY: Record<SpotKind, string> = {
  keys: "Sit down and play the keys.", drums: "Sit down and play the drums.", bass: "Sit down and play the bass.", piano: "Sit down and play an electric piano.",
  guitar: "Plug a guitar in and play it through an amp.", aux: "Send any sound you have into the room.", rack: "Play a plugin from this seat.", dj: "Two decks and a mixer for your set.",
  desk: "Mix the whole room from here.", booth: "Sing or talk into the room.", couch: "Sit and listen.",
};
const ON: Partial<Record<DecorKind, Shelf>> = { piano: "play", micStand: "play", drumMachine: "play", modular: "play", monitor: "sound", wedge: "sound" };

/** Boxes in a group: the walls and the booth are made of these. */
function boxes(...of: [THREE.Material, number, number, number, number, number, number][]): THREE.Group {
  const g = new THREE.Group();
  for (const [m, w, h, d, x, y, z] of of) { const o = new THREE.Mesh(metreUV(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); g.add(o); }
  return g;
}
const glass = () => new THREE.MeshStandardMaterial({ color: "#bcd6e6", roughness: 0.1, transparent: true, opacity: 0.35 });
const WALL_H = 2.4, T = 0.12;
const wall = () => boxes([wallLook("drywall"), 2.4, WALL_H, T, 0, WALL_H / 2, 0]);
const doorway = () => { const m = wallLook("drywall"); return boxes([m, 0.75, WALL_H, T, -0.825, WALL_H / 2, 0], [m, 0.75, WALL_H, T, 0.825, WALL_H / 2, 0], [m, 0.9, 0.35, T, 0, WALL_H - 0.175, 0]); };
const windowed = () => { const m = wallLook("drywall"); return boxes([m, 0.6, WALL_H, T, -0.9, WALL_H / 2, 0], [m, 0.6, WALL_H, T, 0.9, WALL_H / 2, 0], [m, 1.2, 0.9, T, 0, 0.45, 0], [m, 1.2, 0.4, T, 0, WALL_H - 0.2, 0], [glass(), 1.2, 1.1, 0.02, 0, 1.45, 0]); };
const booth = () => { const m = wallLook("drywall"); return boxes([surface("fabric", "#3a3f45"), 2.4, 0.04, 2.4, 0, 0.02, 0], [m, 2.4, WALL_H, T, 0, WALL_H / 2, -1.14], [m, T, WALL_H, 2.16, -1.14, WALL_H / 2, 0], [m, T, WALL_H, 2.16, 1.14, WALL_H / 2, 0], [glass(), 2.16, WALL_H, 0.02, 0, WALL_H / 2, 1.14]); };
/** A material, as a sample board. */
const sample = (m: Material) => boxes([wallLook(m), 1.6, 1.2, 0.06, 0, 0.6, 0]);

const FLOOR = "Click the floor to put it down";
export const PIECES: readonly PieceFor[] = [
  { id: "wall", shelf: "build", name: "Wall", say: "Splits the room, and changes how it sounds.", how: "Drag across the floor to put it up", hold: { tool: "wall" }, model: wall },
  { id: "door", shelf: "build", name: "Doorway", say: "A way through an inside wall.", how: "Click a wall to knock it through, again to brick it up", hold: { tool: "door" }, model: doorway },
  { id: "window", shelf: "build", name: "Window", say: "Daylight in an outside wall.", how: "Click an outside wall to put it in", hold: { tool: "window" }, model: windowed },
  { id: "booth", shelf: "build", name: "Vocal booth", say: "A quiet room in the room, with glass on one side.", how: FLOOR, hold: { tool: "booth" }, model: booth },
  ...SEATS.map((kind): PieceFor => ({ id: `seat-${kind}`, shelf: kind === "couch" ? "furnish" : "play", name: cap(NAMES[kind]), say: SEAT_SAY[kind], how: FLOOR, hold: { tool: "place", kind }, model: () => spotModel(newSpot("shop", kind, [0, 0])) })),
  ...DECOR_KINDS.map((kind): PieceFor => ({
    id: `decor-${kind}`, shelf: ON[kind] ?? "furnish", name: cap(DECOR_NAMES[kind]), say: ON[kind] ? "A set piece: it stands there and makes no sound." : "Dresses the room.", how: FLOOR, hold: { tool: "decor", kind },
    model: () => prop({ kind, at: [0, 0], yaw: Math.PI, ...DECOR[kind]!, seed: 13 }, propMat), ...(OUTDOOR_DECOR.includes(kind) ? { outdoor: true as const } : {}),
  })),
  { id: "pa", shelf: "sound", name: "PA stack", say: "The speakers the crowd hears, stacked as this room's rig has them.", how: "Click the ground to stand it there, facing the middle", hold: { tool: "pa" }, model: (room) => paStack({ at: [0, 0], yaw: 0 }, undefined, roomRig(room).stack) },
  ...MATERIAL_IDS.map((material): PieceFor => ({ id: `paint-${material}`, shelf: "paint", name: cap(MATERIALS[material].name), say: "Changes how the room looks, and how long it rings.", how: "Click the floor or a wall to cover it", hold: { tool: "paint", material }, model: () => sample(material) })),
];

/** How many of a piece stand in the room; null for one that isn't counted (a doorway, a material). */
export function countOf(p: PieceFor, room: StudioDef): number | null {
  const h = p.hold;
  if (h.tool === "place") return room.spots.filter((s) => s.kind === h.kind).length;
  if (h.tool === "decor") return (room.props ?? []).filter((x) => x.kind === h.kind).length;
  if (h.tool === "pa") return rigStacks(room).length;
  if (h.tool === "booth") return new Set(room.walls.flatMap((w) => (w.booth ? [w.booth] : []))).size;
  return h.tool === "wall" ? room.walls.filter((w) => !w.booth).length : null;
}
