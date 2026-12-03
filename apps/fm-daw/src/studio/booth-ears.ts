// What the control room's glass and its main monitors do to what you hear (#6878): pure, so the guitar line and a
// test share it. The control room is the floor between a glass wall and the outside wall behind the desk
// (control-room.ts `boothOf`). A player on the other side of the glass from you comes through it dulled; sitting or
// standing in the control room, you also hear every player through the main monitors, as the engineer does.
import type { StudioDef } from "./room.ts";

/** The control room's floor, metres: x0..x1 across, z0..z1 deep; `glass` is the window wall's z. */
export interface Booth { x0: number; x1: number; z0: number; z1: number; glass: number }

/** The glass dulls what comes through it: a low pass about here, Hz, and this much of the level. */
export const GLASS_HZ = 650, GLASS_LEVEL = 0.4;
/** The main monitors play each player at this level, wherever they stand, while you are in the control room. */
export const MONITOR_LEVEL = 0.75;

export const inBooth = (b: Booth | null, x: number, z: number) => !!b && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;

/** How a player at `from` reaches you at `me`: through the glass (dulled) or not, and through the monitors or not. */
export function heardThrough(b: Booth | null, me: { x: number; z: number }, from: { x: number; z: number }) {
  const mine = inBooth(b, me.x, me.z), theirs = inBooth(b, from.x, from.z);
  return { glass: mine !== theirs, monitors: mine && !theirs };
}

/**
 * The control room of `def`: the floor behind the glass wall (running across x) nearest the desk, between the walls
 * either side of the desk and out to the wall behind it (the room's own walls where none is drawn): the live room's
 * strip behind its window, or a booth standing in a hall. Null in a room with no desk or no such glass in front of it.
 */
export function boothOf(def: StudioDef): Booth | null {
  const desk = def.spots.find((s) => s.kind === "desk");
  if (!desk || def.outdoor) return null;
  const { w, d } = def.size, [dx, dz] = desk.at;
  const across = def.walls.filter((wl) => wl.from[1] === wl.to[1]), down = def.walls.filter((wl) => wl.from[0] === wl.to[0]);
  const spans = (a: number, b: number, v: number) => v >= Math.min(a, b) && v <= Math.max(a, b);
  let glass: number | null = null;
  for (const wl of across) {
    if (!wl.glass || !spans(wl.from[0], wl.to[0], dx)) continue;
    if (glass === null || Math.abs(wl.from[1] - dz) < Math.abs(glass - dz)) glass = wl.from[1];
  }
  if (glass === null) return null;
  const g = glass, side = Math.sign(dz - g);
  // the wall behind the desk: the nearest across it on the desk's side, else the room's
  let far = side < 0 ? -d / 2 : d / 2;
  for (const wl of across) { const z = wl.from[1]; if (z !== g && (z - dz) * side > 0 && Math.abs(z - dz) < Math.abs(far - dz) && spans(wl.from[0], wl.to[0], dx)) far = z; }
  // the walls either side: the nearest running down past the desk, else the room's
  let x0 = -w / 2, x1 = w / 2;
  for (const wl of down) {
    const x = wl.from[0];
    if (!spans(wl.from[1], wl.to[1], dz)) continue;
    if (x < dx && x > x0) x0 = x;
    if (x > dx && x < x1) x1 = x;
  }
  return side < 0 ? { x0, x1, z0: far, z1: g, glass: g } : { x0, x1, z0: g, z1: far, glass: g };
}
