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
  /** Where it goes: on the floor (left out), on a wall, on top of something, from the ceiling. */
  goes?: "wall" | "top" | "ceiling";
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
  counter: { wide: [0.4, 0.8, 2.4], main: "paint", budget: [4600, 420] },
  "wall-cupboard": { wide: [0.4, 0.8, 1.6], main: "paint", budget: [1700, 160], goes: "wall", up: 1.42 },
  "cooker-hood": { wide: [0.6, 0.6, 0.9], main: "enamel", budget: [500, 120], goes: "wall", up: 1.6 },
  "kitchen-island": { wide: [1.2, 1.6, 2.4], main: "paint", budget: [6000, 520] },
  "bar-stool": { wide: [0.4, 0.4, 0.4], main: "wood", budget: [1500, 220] },
  pans: { wide: [0.56, 0.56, 0.56], main: "enamel", budget: [2400, 240], goes: "top", up: 0.945 },
  kettle: { wide: [0.24, 0.24, 0.24], main: "enamel", budget: [2000, 200], goes: "top", up: 0.945 },
  toaster: { wide: [0.3, 0.3, 0.3], main: "enamel", budget: [1500, 80], goes: "top", up: 0.91 },
  "coffee-maker": { wide: [0.24, 0.24, 0.24], main: "iron", budget: [2400, 160], goes: "top", up: 0.91 },
  microwave: { wide: [0.48, 0.48, 0.48], main: "enamel", budget: [900, 80], goes: "top", up: 0.91 },
  "knife-block": { wide: [0.42, 0.42, 0.42], main: "wood", budget: [900, 100], goes: "top", up: 0.91 },
  bin: { wide: [0.3, 0.3, 0.3], main: "steel", budget: [1500, 280] },
  "fruit-bowl": { wide: [0.32, 0.32, 0.32], main: "ceramic", budget: [3600, 360], goes: "top", up: 0.91 },
  dishwasher: { wide: [0.6, 0.6, 0.6], main: "enamel", budget: [700, 100] },
  toilet: { wide: [0.38, 0.38, 0.38], main: "ceramic", budget: [4200, 420] },
  basin: { wide: [0.55, 0.55, 0.55], main: "ceramic", budget: [2600, 360] },
  bath: { wide: [1.7, 1.7, 1.7], main: "ceramic", budget: [3400, 420] },
  shower: { wide: [0.8, 0.9, 1.2], main: "ceramic", budget: [3200, 300] },
  "bathroom-mirror": { wide: [0.45, 0.6, 0.9], main: "paint", budget: [900, 120], goes: "wall", up: 1.2 },
  "towel-rail": { wide: [0.5, 0.6, 0.6], main: "cloth2", budget: [3000, 300], goes: "wall", up: 0.7 },
  "bath-mat": { wide: [0.6, 0.75, 0.9], main: "cloth2", budget: [1300, 40] },
  "loo-roll": { wide: [0.16, 0.16, 0.16], main: "chrome", budget: [1000, 80], goes: "wall", up: 0.62 },
  "bathroom-shelf": { wide: [0.4, 0.5, 0.8], main: "wood", budget: [2600, 200], goes: "wall", up: 1.3 },
  "floor-lamp": { wide: [0.42, 0.42, 0.42], main: "iron", budget: [2200, 260] },
  "table-lamp": { wide: [0.28, 0.28, 0.28], main: "enamel", budget: [2200, 220], goes: "top", up: 0.52 },
  bookcase: { wide: [0.6, 0.9, 1.6], main: "wood", budget: [9000, 1100] },
  rug: { wide: [1.4, 2.4, 3.4], main: "cloth", budget: [2200, 240] },
  curtains: { wide: [1.2, 1.8, 3], main: "cloth", budget: [5200, 260] },
  "house-plant": { wide: [0.8, 0.8, 0.8], main: "enamel", budget: [4600, 460] },
  desk: { wide: [1.1, 1.3, 1.8], main: "wood", budget: [1500, 180] },
  "long-mirror": { wide: [0.45, 0.5, 0.7], main: "wood", budget: [700, 160] },
  "clothes-rail": { wide: [0.8, 1, 1.5], main: "iron", budget: [16500, 900] },
  wardrobe: { wide: [1.1, 1.2, 2.4], main: "paint", budget: [4200, 420] },
  "chest-of-drawers": { wide: [0.7, 0.9, 1.3], main: "wood", budget: [2600, 280] },
  "tv-bench": { wide: [1.2, 1.6, 2.2], main: "wood", budget: [1800, 260] },
  tv: { wide: [0.9, 1.25, 1.65], main: "iron", budget: [1200, 320], goes: "top", up: 0.45 },
  "hanging-lamp": { wide: [0.3, 0.45, 0.6], main: "enamel", budget: [2600, 420], goes: "ceiling", up: 1.5 },
  "place-setting": { wide: [0.42, 0.42, 0.42], main: "cloth2", budget: [4200, 420], goes: "top", up: 0.745 },
  "washing-machine": { wide: [0.6, 0.6, 0.6], main: "enamel", budget: [5200, 420] },
  "desk-chair": { wide: [0.62, 0.62, 0.62], main: "cloth", budget: [5000, 480] },
  computer: { wide: [0.58, 0.58, 0.58], main: "iron", budget: [2600, 320], goes: "top", up: 0.74 },
  laptop: { wide: [0.33, 0.33, 0.33], main: "steel", budget: [1900, 240], goes: "top", up: 0.74 },
  "coat-hooks": { wide: [0.7, 0.9, 1.6], main: "wood", budget: [7600, 420], goes: "wall", up: 0.86 },
  "upright-piano": { wide: [1.5, 1.5, 1.5], main: "wood", budget: [6000, 420] },
  "piano-stool": { wide: [0.5, 0.6, 0.8], main: "cloth", budget: [2200, 160] },
  fireplace: { wide: [1.2, 1.4, 1.7], main: "paint", budget: [10000, 420] },
  "side-table": { wide: [0.4, 0.45, 0.6], main: "wood", budget: [1500, 260] },
  footstool: { wide: [0.5, 0.6, 0.9], main: "cloth", budget: [5600, 140] },
  "wall-shelf": { wide: [0.7, 0.9, 1.4], main: "wood", budget: [5200, 420], goes: "wall", up: 1.29 },
  cushions: { wide: [0.8, 0.8, 0.8], main: "cloth", budget: [8400, 260], goes: "top", up: 0.43 },
  beanbag: { wide: [0.8, 0.9, 1], main: "cloth", budget: [4600, 260] },
  "desk-lamp": { wide: [0.16, 0.16, 0.16], main: "enamel", budget: [3400, 340], goes: "top", up: 0.74 },
  "reading-chair": { wide: [0.76, 0.8, 0.9], main: "cloth", budget: [7900, 480] },
  "book-open": { wide: [0.3, 0.3, 0.3], main: "cloth", budget: [2600, 300], goes: "top", up: 0.74 },
  "acoustic-guitar": { wide: [0.39, 0.39, 0.39], main: "wood", budget: [7600, 420] },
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
