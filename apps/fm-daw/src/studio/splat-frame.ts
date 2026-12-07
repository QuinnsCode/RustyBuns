// Which way up a venue's splat file was written (#6772), and how it is stood up in the studio's y-up world. Pure, so
// the drawn splat (venue-splat.ts) and its ground's heights (groundMap) stand it up the same way.
//
//   capture  a ShareSplat capture: y-down, as capture tools write it; half a turn about x stands it up, round its own origin.
//   room     a splat room (apps/splat-rooms: an InteriorGS scene or one built by rooms/build.ts): z-up metres, its
//            floor at z = 0 and its footprint off in +x/+y. A quarter turn about x stands it up, and its footprint's
//            middle comes to the venue's `at`, so the seats stand in the middle of the room.

export const SPLAT_FRAMES = ["capture", "room"] as const;
export type SplatFrame = (typeof SPLAT_FRAMES)[number];

/** The turn (x, y, z, w) that stands a file of each frame up, before the venue's own turn. */
export const FRAME_TURN: Record<SplatFrame, readonly [number, number, number, number]> = {
  capture: [1, 0, 0, 0],
  room: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
};

/** Where a point of the file lands once stood up (before the venue's scale, turn and `at`). `mid` is the middle of a
 *  room's footprint in the file's own x and y (its splats' bounding box); a capture ignores it. */
export function standUp(frame: SplatFrame, x: number, y: number, z: number, mid: readonly [number, number] = [0, 0]): [number, number, number] {
  return frame === "room" ? [x - mid[0], z, -(y - mid[1])] : [x, -y, -z];
}
