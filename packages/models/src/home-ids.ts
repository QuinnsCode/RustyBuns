// What a home can hold, as plain numbers (#8640): each thing's id, how wide it comes, where it goes, what its colour paints
// and what it may cost to draw. No three.js here, so a guard in a Worker can read it; home.ts builds the models from it.

/** What a colour can be put on. Things in the same one are offered the same colours. */
export type Paints = "cloth" | "cloth2" | "duvet" | "wood" | "paint" | "enamel" | "ceramic" | "steel" | "chrome" | "iron";
export interface HomeFacts {
  /** How wide it can be, in metres: least, usual, most. */
  wide: readonly [least: number, usual: number, most: number];
  main: Paints;
  /** Triangles it may cost, up close and from across a room. */
  budget: readonly [near: number, far: number];
  /** Where it goes: on the floor (left out), on a wall, on top of something. */
  goes?: "wall" | "top";
  /** How high its foot usually is, metres. Its spots count from its own foot, so the floor is this far under them. */
  up?: number;
}
export const HOME = {
  sofa: { wide: [1.5, 2.1, 2.8], main: "cloth", budget: [9000, 500] },
  armchair: { wide: [0.7, 0.74, 0.85], main: "cloth", budget: [4500, 420] },
  "coffee-table": { wide: [0.8, 1.1, 1.4], main: "wood", budget: [1600, 200] },
  "dining-chair": { wide: [0.42, 0.45, 0.52], main: "cloth", budget: [2200, 260] },
  "dining-table": { wide: [1.2, 1.6, 2.4], main: "wood", budget: [1200, 160] },
  bed: { wide: [0.9, 1.6, 1.9], main: "duvet", budget: [9000, 420] },
  "bedside-table": { wide: [0.38, 0.45, 0.55], main: "wood", budget: [900, 200] },
  fridge: { wide: [0.55, 0.6, 0.7], main: "enamel", budget: [2600, 200] },
  cooker: { wide: [0.6, 0.6, 0.6], main: "enamel", budget: [5200, 320] },
  "sink-unit": { wide: [0.8, 1.2, 2.4], main: "paint", budget: [4200, 320] },
} as const satisfies Record<string, HomeFacts>;
export type HomeId = keyof typeof HOME;
export const HOME_IDS = Object.keys(HOME) as HomeId[];
/** What there is to choose about a thing once it is picked. */
export const homeChoices = (id: HomeId): HomeFacts => HOME[id];

export interface Swatch { name: string; hex: string }
/** A short set for each stuff. What a thing comes in when nobody picks is one of them. */
export const COLORS = {
  cloth: [["Clay", "#a9674a"], ["Pine", "#2f6f66"], ["Oat", "#c9b79a"], ["Slate", "#4a5560"], ["Mustard", "#b98a35"], ["Plum", "#6b4353"]],
  wood: [["Honey", "#b07b4c"], ["Birch", "#d3b68c"], ["Walnut", "#6b4630"], ["Cherry", "#8f4d35"], ["Smoke", "#4a4240"], ["Bleached", "#c9bda8"]],
  painted: [["Cream", "#e4ddcd"], ["White", "#f2f0ea"], ["Sage", "#8b9b83"], ["Pine", "#2f5f58"], ["Clay", "#b06a4c"], ["Graphite", "#34383c"]],
} as const satisfies Record<string, readonly (readonly [name: string, hex: string])[]>;
const SET: Partial<Record<Paints, keyof typeof COLORS>> = { cloth: "cloth", cloth2: "cloth", duvet: "cloth", wood: "wood", paint: "painted", enamel: "painted" };
/** The colours to offer for a thing; none for steel, chrome and china, which stay as they are. */
export const swatches = (id: HomeId): Swatch[] => { const s = SET[HOME[id].main]; return s ? COLORS[s].map(([name, hex]) => ({ name, hex })) : []; };
