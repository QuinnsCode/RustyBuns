// The mythics' films (#8258): an entrance each, in its own place and its own manner, and two finishes, one for the bind
// (it goes into the Book its own way) and one for the loss (what it does with you). This file is the cutting list: how
// long each shot runs, what is heard and when, where the two-second version starts. No three.js and no DOM: the
// director plays it and the tests read it. src/films/stage.ts draws it, one set a mythic (src/films/<id>.ts).
// The words are content/films.json: one line of the Book's at most, over a quiet shot, never over the scare.
import type { Scene } from "../director.ts";
import WORDS from "../../content/films.json";
import { LOCKS } from "../world/locks.ts";
import { WORDS as TITANS, type TitanId } from "../world/titans.ts";

export type Mythic = keyof typeof WORDS;
export const PARTS = ["entrance", "bind", "loss"] as const;
export type Part = (typeof PARTS)[number];
export const filmed = (id: string): id is Mythic => Object.hasOwn(WORDS, id);
export const FILMED = Object.keys(WORDS).filter(filmed);
/** The boundary legends with a film (the titans, src/world/titans.ts): an entrance only, since nobody binds one. Its line is content/titans.json's. */
export const LEGENDS = ["blue-ox", "megalodon", "leviathan"] as const satisfies readonly TitanId[];
export type Legend = (typeof LEGENDS)[number];
export const isLegend = (id: string): id is Legend => LEGENDS.some((x) => x === id);
/** The lairs whose way in has a film (the dungeons, src/world/locks.ts), and each one's region. Its line is content/locks.json's. */
export const LAIRS = { "cedar-works": 1 } as const;
export type Lair = keyof typeof LAIRS;
export const isLair = (id: string): id is Lair => Object.hasOwn(LAIRS, id);
export const LAIR_IDS = Object.keys(LAIRS).filter(isLair);
/** The film of the way in to region n's lair, if it has one. */
export const lairOf = (n: number) => LAIR_IDS.find((id) => LAIRS[id] === n);
/** Whoever a film is about. */
export type Star = Mythic | Legend | Lair;
export const STARS: readonly Star[] = [...FILMED, ...LEGENDS, ...LAIR_IDS];
export const partsOf = (id: Star): readonly Part[] => (isLegend(id) || isLair(id) ? ["entrance"] : PARTS);
/** Whose name a legend's or a lair's film goes by. */
export const calledOf = (id: Legend | Lair) => (isLair(id) ? LOCKS.get(LAIRS[id])!.name : TITANS[id].name);

/** What a film can sound like (src/films/sound.ts). */
export type Sound = "hoof" | "wing" | "howl" | "howl-far" | "breath" | "hum" | "snap" | "splash" | "bell" | "tap" | "thump" | "clap" | "shriek" | "wind" | "waltz" | "step" | "flock" | "pour" | "bellow" | "creak" | "drain" | "catch" | "doors"
  // the entrances' (src/entrances.ts)
  | "rustle" | "yowl" | "growl" | "crack" | "hiss" | "rattle" | "sob" | "yodel" | "squeak" | "whistle" | "croak" | "chain" | "crackle" | "purr" | "whinny" | "laugh" | "caw" | "drum";
export interface Cuts {
  /** Seconds each shot runs, in order: the set has one take for each. */
  cuts: readonly number[];
  /** The second the two-second version starts at: the best moment. */
  short: number;
  /** When the Book's line comes up, and when it is gone again. */
  say: readonly [from: number, to: number];
  sounds: readonly (readonly [at: number, what: Sound])[];
}
/** How long a film runs once you have seen it whole. */
export const SHORT = 2;

const each = (at: readonly number[], what: Sound) => at.map((t): [number, Sound] => [t, what]);
const every = (from: number, gap: number, n: number, what: Sound) => each(Array.from({ length: n }, (_, i) => from + i * gap), what);
/** When each hoofprint lands on the roof: the tread quickens, stops, and the last two are close enough to touch. */
export const PRINTS = [1.1, 1.8, 2.5, 3.3, 3.8, 4.3, 4.75, 5.2, 5.6, 6.0, 6.7, 7.3] as const;
/** The dancer's steps, one a beat. The thirteenth is late. */
export const STEPS = [2.6, 3.05, 3.5, 3.95, 4.4, 4.85, 5.3, 5.75, 6.2, 6.65, 7.1, 7.55, 8.9] as const;

export const CUTS: Record<Mythic, Record<Part, Cuts>> = {
  "jersey-devil": {
    entrance: { cuts: [3.2, 3.2, 2.1, 3], short: 8.9, say: [0.5, 3], sounds: [[0, "wind"], ...each(PRINTS, "hoof"), [8.9, "wing"], [9.6, "shriek"], [10.3, "wing"]] },
    bind: { cuts: [2.1, 2.1, 1.5], short: 2.1, say: [4.3, 5.7], sounds: [[0.1, "shriek"], ...every(0.7, 0.28, 5, "hoof"), ...every(2.2, 0.2, 9, "hoof"), [4.25, "clap"]] },
    loss: { cuts: [1.9, 3.7], short: 1.9, say: [3, 5.4], sounds: [...every(0, 0.6, 3, "wing"), [2, "wind"]] },
  },
  mothman: {
    entrance: { cuts: [3.2, 2.2, 0.9, 3.2], short: 7.3, say: [0.5, 2.9], sounds: [[0, "wind"], [1.8, "hum"], [6.3, "wing"], [7.3, "wing"], [8.2, "wing"]] },
    bind: { cuts: [2.7, 2, 1.2], short: 1.9, say: [4.7, 5.8], sounds: [[0, "hum"], ...every(0.2, 0.42, 9, "wing"), [4.6, "clap"]] },
    loss: { cuts: [1.7, 3.1], short: 1.7, say: [2.8, 4.7], sounds: [[0, "wing"], [0.6, "clap"], [1, "wing"], [1.7, "wind"], [2.65, "thump"], [2.9, "wing"], [3.5, "wing"]] },
  },
  hidebehind: {
    entrance: { cuts: [2.8, 2.3, 2.1, 2, 2.6], short: 9.6, say: [0.6, 2.7], sounds: [[0, "wind"], [2.6, "snap"], [4.9, "snap"], [7.1, "breath"], [9.4, "thump"]] },
    bind: { cuts: [3, 1.6], short: 1.3, say: [3.1, 4.5], sounds: [[0.6, "snap"], [1.5, "breath"], [2.9, "clap"]] },
    loss: { cuts: [4.8], short: 1.2, say: [2.9, 4.7], sounds: [[0, "wind"], [1.5, "snap"], [2, "thump"]] },
  },
  sasquatch: {
    entrance: { cuts: [3.2, 3.2, 2.4, 3.2], short: 9.6, say: [1, 3], sounds: [[0, "wind"], [3.4, "breath"], [5.4, "breath"], [7.3, "breath"], [8.9, "snap"], [9.8, "thump"], [10.7, "breath"]] },
    bind: { cuts: [2.5, 2.4], short: 1.4, say: [3.3, 4.8], sounds: [[0.3, "breath"], [1.6, "breath"], [2.9, "clap"]] },
    loss: { cuts: [2.7, 3], short: 3.6, say: [3.2, 5.5], sounds: [...every(0.2, 0.8, 3, "thump"), [3.2, "breath"]] },
  },
  champ: {
    entrance: { cuts: [2.4, 2, 2.4, 3.6], short: 7.4, say: [0.3, 2.3], sounds: [[2.8, "tap"], [3.6, "tap"], [4.8, "hum"], [6.9, "splash"], [8.6, "breath"]] },
    bind: { cuts: [3.2, 1.9], short: 1, say: [3.5, 5], sounds: [...every(0.6, 0.85, 3, "splash"), [3.1, "clap"]] },
    loss: { cuts: [1.8, 3.6], short: 1.6, say: [2.9, 5.2], sounds: [[0, "splash"], [1.2, "splash"], [1.9, "thump"], [2.7, "tap"]] },
  },
  chupacabra: {
    entrance: { cuts: [3, 2.6, 2.4, 3], short: 9, say: [0.7, 2.8], sounds: [[0.4, "bell"], [1.7, "bell"], [3.5, "bell"], [8, "breath"], [9.2, "snap"], [9.7, "shriek"]] },
    bind: { cuts: [2.5, 2], short: 0.8, say: [2.8, 4.4], sounds: [[0.7, "snap"], [1.9, "clap"], [3, "bell"]] },
    loss: { cuts: [1.4, 3.6], short: 1.6, say: [2.6, 4.9], sounds: [[0, "breath"], [0.6, "thump"], [1.8, "bell"], [3.4, "bell"]] },
  },
  rougarou: {
    entrance: { cuts: [2.6, 3.4, 1.9, 1.4, 3], short: 9.6, say: [0.5, 2.5], sounds: [[0, "waltz"], ...each(STEPS, "tap"), [8.9, "thump"], [10, "breath"]] },
    bind: { cuts: [3.2, 1.6], short: 1.6, say: [3.3, 4.7], sounds: [...every(0.3, 0.2, 13, "tap"), [3.1, "clap"]] },
    loss: { cuts: [2.4, 3.2], short: 2.6, say: [3.2, 5.4], sounds: [[0, "waltz"], [2.4, "wind"], ...every(2.7, 0.45, 6, "tap")] },
  },
  "ozark-howler": {
    entrance: { cuts: [5, 3, 2.6, 3.2], short: 11.5, say: [1.4, 3.9], sounds: [[0.1, "howl"], [5.2, "howl-far"], [8.2, "wind"], [10.8, "breath"], ...every(11.8, 0.4, 3, "thump")] },
    bind: { cuts: [2.6, 2.3], short: 1, say: [3.2, 4.8], sounds: [[0, "howl-far"], [2.5, "clap"], [3.9, "thump"]] },
    loss: { cuts: [1.6, 0.8, 3], short: 0.4, say: [3.1, 5.2], sounds: [[0, "howl"], [1.6, "wind"], [2.7, "thump"]] },
  },
};
/** The legends' own list. The Blue Ox: a puddle, the camp, a hill too many, the hoof out of the lake, over its back, and you under it.
 *  The Megalodon: the sea goes out, the bell stops, one lantern from high up, from under it, the leap, and what the sea leaves you. */
const LEGEND_CUTS: Record<Legend, Cuts> = {
  "blue-ox": { cuts: [4.2, 4.6, 11.4, 5.4, 6.2, 5.6], short: 14.6, say: [9.3, 12.2], sounds: [
    [0, "wind"], [1.2, "step"], [3, "step"], [4.6, "tap"], [5.3, "tap"], [5.8, "step"], [6.2, "flock"], [6.4, "tap"], [8.8, "wind"],
    [11.9, "breath"], [13.4, "bellow"], [19.4, "step"], [20.9, "pour"], [22.3, "pour"], [24.2, "step"], [24.3, "splash"], [25.8, "wind"], [27.2, "step"], [29.6, "breath"], [30.6, "step"], [32.6, "wind"], [36, "step"]] },
  megalodon: { cuts: [4.8, 4.2, 7.4, 4, 8.4, 4.8], short: 22.4, say: [9.6, 13.6], sounds: [
    [0, "wind"], [0.6, "creak"], [1.5, "drain"], [3, "drain"], [4, "creak"], [4.25, "thump"], [5, "bell"], [6.1, "bell"], [6.3, "flock"], [8, "wind"], [9.4, "breath"], [12.4, "breath"], [16.4, "drain"], [18.6, "bellow"],
    [21.6, "splash"], [21.9, "pour"], [23.4, "pour"], [26.4, "splash"], [26.6, "thump"], [27.2, "pour"], [29.2, "pour"], [30.6, "drain"], [32, "tap"], [33, "wind"]] },
  leviathan: { cuts: [5.5, 7.2, 5.1, 5.6, 6.8, 1.8, 8.4, 4, 1.5, 5.5], short: 32, say: [15.4, 18.2], sounds: [
    [0, "wind"], [1.4, "bell"], [3.6, "creak"], [6, "bell"], [8.4, "hum"], [10, "creak"], [13.1, "tap"], [14, "tap"], [15.2, "drain"], [16.4, "wind"],
    [18, "drain"], [19.2, "thump"], [20, "bell"], [20.6, "creak"], [21.2, "thump"], [21.5, "bell"], [22.2, "creak"], [22.8, "thump"],
    [24, "hum"], [26.2, "breath"], [27.6, "drain"], [28, "pour"], [32.3, "splash"], [32.6, "pour"], [33, "breath"], [34.1, "splash"], [34.3, "pour"], [34.9, "splash"], [36, "pour"], [36.5, "splash"], [37.8, "pour"], [38.3, "splash"], [38.6, "hum"], [40.2, "pour"],
    [40.8, "drain"], [41.8, "creak"], [42.8, "pour"], [43.3, "creak"], [44.12, "wing"], [44.4, "snap"], [44.42, "clap"], [44.8, "step"], [44.84, "thump"], [45, "wind"], [45.6, "drain"], [46.4, "breath"], [46.8, "pour"], [47.8, "pour"], [48.4, "breath"], [49.2, "pour"], [50, "splash"], [50.5, "pour"]] },
};
/** The lairs'. The cedar works: black water, the wheel, the swamp going out, the lamps, the doors, and the chimney. */
const LAIR_CUTS: Record<Lair, Cuts> = {
  "cedar-works": { cuts: [5, 4.4, 9.6, 4.6, 5.4, 4.6], short: 12, say: [1, 4.2], sounds: [
    [0, "wind"], [1.4, "tap"], [3.3, "tap"], [5.5, "creak"], [6.2, "creak"], [6.9, "creak"], [7.9, "thump"], [8.3, "drain"], [9.9, "step"], [11, "pour"], [12.4, "drain"], [13, "pour"], [14.6, "pour"], [16.2, "drain"], [17.4, "pour"],
    [19.6, "catch"], [20.22, "catch"], [20.84, "catch"], [21.46, "catch"], [22.08, "catch"], [23.8, "creak"], [25, "thump"], [25.5, "doors"], [27, "breath"], [29.55, "hoof"], [30.05, "hoof"], [30.5, "hoof"], [31.05, "hoof"], [31.8, "breath"], [32.6, "wing"]] },
};
export const cutsOf = (id: Star, part: Part): Cuts => (isLegend(id) ? LEGEND_CUTS[id] : isLair(id) ? LAIR_CUTS[id] : CUTS[id][part]);
const lineOf = (id: Star, part: Part) => (isLegend(id) ? TITANS[id].film ?? "" : isLair(id) ? LOCKS.get(LAIRS[id])!.words.film ?? "" : WORDS[id][part]);
export const secondsOf = (id: Star, part: Part) => cutsOf(id, part).cuts.reduce((a, b) => a + b, 0);

/** What the stage draws: whose film, which part, and the second of it. */
export interface Rolling { id: Star; part: Part; t: number }

/** A mythic's film, whole or (`short`) its best two seconds. Any key skips it, and it holds the fight as an intro does. */
export function film(id: Star, part: Part, short = false): Scene {
  const { say, short: from } = cutsOf(id, part), seconds = short ? SHORT : secondsOf(id, part), t0 = short ? from : 0;
  return {
    id: "film", seconds, skip: true, hold: true, bars: 1, tape: 0, freeze: 0,
    // the short one is the moment itself, so nobody talks over it
    lines: short ? [] : [[say[0], lineOf(id, part)], [say[1], ""]],
    film: (t) => ({ id, part, t: t0 + t }),
    look: (t) => ({ dip: Math.max(1 - t / 0.35, 1 - (seconds - t) / 0.22, 0) }),
  };
}

const SEEN_KEY = "mythic-masters.films";
/** The films seen (or skipped) on this device: each plays whole once, then its two-second version. */
export function seenFilms(store: Pick<Storage, "getItem" | "setItem">) {
  const read = () => { try { return new Set((store.getItem(SEEN_KEY) ?? "").split(",").filter(Boolean)); } catch { return new Set<string>(); } };
  return {
    has: (id: string, part: Part) => read().has(`${id}:${part}`),
    add: (id: string, part: Part) => { try { store.setItem(SEEN_KEY, [...read().add(`${id}:${part}`)].join(",")); } catch { /* a private window: whole again next time */ } },
  };
}
