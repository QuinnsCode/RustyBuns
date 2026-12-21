// How a room is put together in front of you (build-view.ts `swap`, the room card's build mode): the floor spreads out,
// the walls grow up off it, the gear drops in piece by piece, and the speakers stack up last, box on box. Each piece is
// posed off its own resting place, so the last frame is exactly the room as built.
import type * as THREE from "three";
import { clamp } from "@rustybuns/util";

/** How a piece arrives: `spread` out from the middle of the room, `grow` up off the floor, or `drop` in from above. */
export type How = "spread" | "grow" | "drop";
/** A piece on its way in: it starts `at` seconds in and takes `took`; `y` is the height it rests at. */
export interface Piece { o: THREE.Object3D; how: How; at: number; took: number; y: number }

/** Seconds the old room or stack takes to go. */
export const OUT_S = 0.28;
/** How high above its place a piece drops from, metres. */
const DROP_M = 3.5;

const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** A fall and one small bounce, 0 to 1. */
export const landing = (k: number) => (k < 0.7 ? (k / 0.7) ** 2 : 1 - 0.09 * Math.sin(((k - 0.7) / 0.3) * Math.PI));

/** `list` as pieces that start one after another from `from`, all begun within `within` seconds however many there are. */
export function inTurn(list: readonly THREE.Object3D[], how: How, from: number, within: number, took: number): Piece[] {
  const gap = Math.min(0.14, within / Math.max(1, list.length));
  return list.map((o, i) => ({ o, how, at: from + i * gap, took, y: o.position.y }));
}

/** When the last piece is in, seconds. */
export const doneAt = (pieces: readonly Piece[]) => Math.max(0, ...pieces.map((p) => p.at + p.took));

/** Pose every piece as it is `t` seconds in. */
export function pose(pieces: readonly Piece[], t: number) {
  for (const { o, how, at, took, y } of pieces) {
    const k = clamp((t - at) / took, 0, 1);
    o.visible = k > 0;
    if (how === "drop") o.position.y = y + DROP_M * (1 - landing(k));
    // never quite flat: a zero scale has no inverse for the lights to work with
    else if (how === "grow") { const s = Math.max(0.001, easeOut(k)); o.scale.y = s; o.position.y = y * s; }
    else { const s = Math.max(0.001, easeOut(k)); o.scale.set(s, 1, s); }
  }
}
