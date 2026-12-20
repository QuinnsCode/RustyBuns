// The galaxy's twelve wonders: lands we built, always there, round the common city on the second ring out (every
// cell of it but the corners). Nobody owns them and nobody can claim their cells; a cell someone already held before
// the wonders came stays theirs, and that wonder waits for it. Only where they are lives here, so the server reads it
// without the worlds; the worlds themselves (wonderWorlds.ts) load with the galaxy.
import { cellOf } from "./galaxy.ts";

export interface Wonder { readonly slug: string; readonly name: string; readonly x: number; readonly y: number }

export const WONDERS: readonly Wonder[] = [
  { slug: "moon-garden", name: "Moon Garden", x: -1, y: -2 },
  { slug: "space-vortex", name: "Space Vortex", x: 0, y: -2 },
  { slug: "aurora-rink", name: "Aurora Ice Rink", x: 1, y: -2 },
  { slug: "dragon-roost", name: "Sky Dragon Roost", x: 2, y: -1 },
  { slug: "cloud-railway", name: "Cloud Railway", x: 2, y: 0 },
  { slug: "upside-down-sea", name: "Upside-Down Sea", x: 2, y: 1 },
  { slug: "splash-park", name: "Splash Park", x: 1, y: 2 },
  { slug: "clockwork-carnival", name: "Clockwork Carnival", x: 0, y: 2 },
  { slug: "giants-kitchen", name: "Giant's Kitchen", x: -1, y: 2 },
  { slug: "volcano-forge", name: "Volcano Forge", x: -2, y: 1 },
  { slug: "sandworm-dunes", name: "Sandworm Dunes", x: -2, y: 0 },
  { slug: "crystal-caverns", name: "Crystal Caverns", x: -2, y: -1 },
];

/** A wonder's plot id: never a room's (those are 16 hex letters), so no door that takes a plot id finds a room by it. */
export const wonderId = (w: Wonder) => `w-${w.slug}`;
// Made on first ask: galaxy.ts reads this file, and this file reads galaxy.ts's spiral.
let byCell: Map<number, Wonder> | null = null;
const BY_ID = new Map(WONDERS.map((w) => [wonderId(w), w]));

/** The wonder on spiral cell n, or undefined. */
export const wonderOn = (n: number) => (byCell ??= new Map(WONDERS.map((w) => [cellOf(w.x, w.y), w]))).get(n);
/** The wonder with this plot id, or undefined. */
export const wonderById = (id: string | null | undefined) => (id ? BY_ID.get(id) : undefined);
