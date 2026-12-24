// Where craft leave a hull from, read off its sheet: the Duskwing's round launch tubes and the Liberation's open racks.
// The hull is built from these numbers (ships.ts here, blender/hulls.py from the same sheet) and the films fly craft
// from them (src/cinema/launch.ts), so a mouth and the craft in it can't part. Plain data: metres, in the hull's frame.

/** Launch tubes: a round drum let into the belly at `x`, on the centreline, its tubes straight up into the hull. The
 *  mouths stand on `rings` round the drum's axis (radius 0 is the one in the middle), so a salvo leaves as rings. */
export type Tubes = {
  x: number;
  /** The drum's radius, and the hull is open inside it. */
  radius: number;
  rings: readonly { count: number; radius: number }[];
  /** A tube's inner radius: what a craft has to fit in. */
  bore: number;
  /** Heights: the mouths, under the belly, and the closed end up inside the hull. */
  mouth: number; breech: number;
};
/** Open racks: `count` cradles in a row along the top and the underside of each comb slab, on the outside, each craft
 *  held across the hull with its nose out. */
export type Racks = {
  /** The first cradle's x, and how far apart they are. */
  from: number; pitch: number; count: number;
  /** How far out from the spine a held craft's middle is, and how far over (or under) the hull's middle. */
  z: number; y: number;
  /** The prongs between two craft: how thick, and how far along z each pair stands apart. */
  prong: number; apart: number;
};

export type Tube = { ring: number; /** Round the axis from the nose toward starboard. */ angle: number; radius: number; x: number; z: number };
export const tubesOf = (t: Tubes): Tube[] => t.rings.flatMap(({ count, radius }, ring) => Array.from({ length: count }, (_, i) => {
  const angle = ((i + 0.5) / count) * Math.PI * 2;
  return { ring, angle, radius, x: t.x + Math.cos(angle) * radius, z: Math.sin(angle) * radius };
}));

export type Cradle = { x: number; y: number; z: number; /** Starboard 1, port -1. */ side: 1 | -1; over: boolean };
export const cradlesOf = (r: Racks): Cradle[] => ([1, -1] as const).flatMap((side) => [false, true].flatMap((over) =>
  Array.from({ length: r.count }, (_, i) => ({ x: r.from + i * r.pitch, y: over ? r.y : -r.y, z: side * r.z, side, over }))));

/** Craft are drawn this much of their size in the battle (where they are big, to be seen from orbit) in the films. */
export const CRAFT_SIZE = 0.42;
