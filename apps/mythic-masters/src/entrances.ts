// How every creature comes in (#8425): 4 to 7 seconds before its case file (src/casefile.ts), in the ring you stand in,
// with the fighter you are about to fight. Six ways in, picked by its body and its home, and one thing only it does,
// from its lore (content/lore/). Whole the first time you meet it, its last second and a half after that.
//
//   brush   low and fast out of the trees, past your legs
//   above   a shadow, then down onto its mark
//   water   a pool opens, and it comes up through it
//   still   it was standing there all along; you look away and it is closer
//   far     a long way off, walking, its size read against the trees and against you
//   behind  you are in the picture; so is something at your back
//
// Every pose and camera is a function of the second alone, so a strip (scripts/film-strips.ts), a test and the page see the
// same frame. No three.js and no DOM: src/entrance-view.ts and main.ts draw it, the tests read it. A new creature needs a
// row in ENTRANCES (test/entrances.test.ts says so).
import { clamp, lerp, reel, smoothstep as smooth, type Shot, type Vec3 } from "@rustybuns/util";
import type { Scene } from "./director.ts";
import type { Sound } from "./films/script.ts";

export type Way = "brush" | "above" | "water" | "still" | "far" | "behind";
/** The one thing only it does, as a body does it. */
export type Habit = "roll" | "backwards" | "hop" | "shiver" | "rear" | "sway" | "vanish" | "flop" | "circle" | "bow" | "tilt" | "glide" | "ram" | "stomp" | "prowl";
/** What comes off it (src/entrance-view.ts draws each). */
export type Air = "steam" | "fire" | "sparks" | "bolts" | "spray" | "tears" | "dust" | "sand" | "snow" | "leaves" | "splinters" | "mist" | "stink" | "lights" | "gold" | "feathers" | "smoke" | "petals";
export interface Entrance {
  way: Way;
  /** Its voice, heard at its face and again, with its blow. */
  voice: Sound;
  habit: Habit; air: Air;
  /** The bit of its lore the habit is. For whoever edits the row: it is never on screen. */
  only: string;
}
const row = (way: Way, voice: Sound, habit: Habit, air: Air, only: string): Entrance => ({ way, voice, habit, air, only });

export const ENTRANCES: Readonly<Record<string, Entrance>> = {
  // the sighting boards' own
  "wampus-cat": row("brush", "yowl", "prowl", "leaves", "slinks through the laurel at night, all yellow-green eyes"),
  rougarou: row("behind", "growl", "rear", "mist", "gets up onto its hind legs to dance"),
  snallygaster: row("above", "shriek", "sway", "feathers", "swoops on a farm on wings like a barn roof"),
  "beast-of-bray-road": row("brush", "growl", "rear", "dust", "runs on all fours, then stands up"),
  splintercat: row("brush", "crack", "ram", "splinters", "runs at the tree flat out and splits it with its head"),
  "dover-demon": row("still", "hiss", "tilt", "mist", "sits where the headlights found it and looks back"),
  "fresno-nightcrawler": row("far", "hum", "sway", "lights", "a pair of legs, crossing a lawn at its own long stride"),
  "hoop-snake": row("far", "rattle", "roll", "dust", "takes its tail in its mouth and rolls at you like a hoop"),
  "lizard-man": row("behind", "hiss", "stomp", "spray", "runs up behind the car and lands on the roof"),
  "ozark-howler": row("far", "howl", "prowl", "mist", "the howl gets there first"),
  // the other films' own, when a trail or a board has them and not the lair
  "jersey-devil": row("above", "shriek", "hop", "smoke", "hoofprints along the rooftops"),
  mothman: row("above", "hum", "glide", "lights", "hangs over the bridge with two red lights on"),
  hidebehind: row("behind", "breath", "vanish", "leaves", "is always behind whatever you just looked behind"),
  sasquatch: row("far", "breath", "sway", "leaves", "crosses the clearing and looks back once"),
  champ: row("water", "bellow", "sway", "spray", "three humps, then the neck"),
  chupacabra: row("brush", "hiss", "hop", "dust", "goes from goat to goat in hops"),
  // North America
  hodag: row("brush", "growl", "ram", "dust", "horns down, spines up, straight through the county fair"),
  squonk: row("still", "sob", "shiver", "tears", "weeps until it is mostly puddle"),
  agropelter: row("above", "crack", "stomp", "splinters", "drops out of a dead tree, with some of the tree"),
  jackalope: row("brush", "yodel", "hop", "dust", "sings your own song back at you, then bolts"),
  "flatwoods-monster": row("above", "hiss", "glide", "stink", "comes down behind the hill and glides, hissing"),
  teakettler: row("behind", "whistle", "backwards", "steam", "walks backwards, on the boil"),
  "fur-bearing-trout": row("water", "splash", "flop", "snow", "a trout in a fur coat, out of water"),
  "loveland-frogman": row("water", "croak", "hop", "sparks", "holds up a wand that throws sparks"),
  // Central and South America
  ahuizotl: row("water", "sob", "bow", "spray", "cries like a child at the water's edge"),
  cadejo: row("behind", "chain", "prowl", "smoke", "hooves behind you on the road home, and a chain"),
  mapinguari: row("far", "bellow", "stomp", "stink", "you smell it before you see it"),
  boitata: row("brush", "crackle", "prowl", "fire", "a snake made of every light it ever ate"),
  curupira: row("still", "whistle", "backwards", "leaves", "its feet point the wrong way, so you followed it here"),
  lobizon: row("behind", "howl", "shiver", "mist", "the seventh son, on a Friday, changing"),
  camahueto: row("water", "bellow", "ram", "dust", "bursts out of the ground and tears for the sea"),
  // Africa
  sphinx: row("still", "purr", "tilt", "sand", "sits in sand to its neck, waiting for an answer"),
  sasabonsam: row("above", "creak", "sway", "leaves", "hangs its legs out of the tree until you walk under"),
  "ninki-nanka": row("water", "hiss", "rear", "lights", "scales like mirrors; you should not have looked"),
  "mokele-mbembe": row("water", "bellow", "stomp", "spray", "stops the river by standing in it"),
  "emela-ntouka": row("water", "bellow", "ram", "spray", "the horn comes up under the elephant"),
  kongamato: row("above", "shriek", "bow", "spray", "comes in low enough to turn a canoe over"),
  grootslang: row("still", "hiss", "rear", "gold", "shows you the diamonds first"),
  // Britain and Ireland
  kelpie: row("water", "whinny", "bow", "spray", "a friendly wet pony, bending down so you can get on"),
  nessie: row("water", "bellow", "bow", "mist", "comes up, sees who it is, thinks about going back"),
  puca: row("behind", "whinny", "rear", "smoke", "comes up behind the piper and throws him on its back"),
  "red-dragon": row("above", "bellow", "stomp", "fire", "wakes under the hill and brings the castle down"),
  afanc: row("water", "splash", "shiver", "spray", "thrashes, and the valley floods"),
  "black-shuck": row("still", "growl", "prowl", "bolts", "came down the aisle in a thunderstorm"),
  "lambton-worm": row("far", "hiss", "circle", "mist", "three times round the hill"),
  // Europe
  troll: row("far", "creak", "stomp", "dust", "was a boulder until a minute ago"),
  "yule-cat": row("far", "yowl", "prowl", "snow", "looks in at the window to see what you got"),
  gryla: row("far", "laugh", "stomp", "snow", "comes down the mountain with the sack"),
  wolpertinger: row("brush", "squeak", "hop", "feathers", "a hare that has been told it can fly"),
  tatzelwurm: row("brush", "hiss", "hop", "stink", "springs out of the rocks, hissing"),
  krampus: row("behind", "chain", "stomp", "snow", "one hoof, one foot, and a chain"),
  tarasque: row("water", "bellow", "stomp", "stink", "sinks the boat, then comes to see who was in it"),
  gevaudan: row("brush", "growl", "circle", "mist", "goes round the flock once, choosing"),
  hydra: row("water", "hiss", "sway", "stink", "all the heads arrive, one after another"),
  minotaur: row("behind", "bellow", "ram", "dust", "you hear it one turning back in the maze"),
  chimera: row("still", "growl", "rear", "fire", "the lion looks at you, then the goat, then the snake"),
  kallikantzaros: row("above", "laugh", "hop", "smoke", "comes down the chimney"),
  zmey: row("above", "bellow", "sway", "fire", "arrives with its own weather, on fire"),
  leshy: row("still", "creak", "circle", "leaves", "you took it for a tree, twice"),
  // Asia
  kappa: row("water", "croak", "bow", "spray", "bows back, and spills the water off its head"),
  kyubi: row("still", "laugh", "circle", "fire", "a lady, until you count the tails"),
  oni: row("far", "laugh", "stomp", "smoke", "puts the drink down first"),
  nue: row("above", "whistle", "sway", "smoke", "a black cloud over the palace that whistles like a bird"),
  tengu: row("above", "caw", "tilt", "feathers", "lands on nothing much, and judges your footwork"),
  raiju: row("above", "clap", "hop", "bolts", "comes down with the lightning"),
  tanuki: row("still", "drum", "shiver", "leaves", "was a tea kettle; drums on its belly"),
  "ushi-oni": row("water", "bellow", "prowl", "stink", "an ox to the neck and a spider after that"),
  dokkaebi: row("behind", "laugh", "vanish", "gold", "here, there, and a club that knocks out gold"),
  imugi: row("water", "hiss", "rear", "bolts", "a thousand years of nearly being a dragon"),
  qilin: row("far", "bell", "glide", "petals", "walks without bending the grass"),
  nian: row("far", "bellow", "shiver", "sparks", "comes at midnight, and cannot stand red or a bang"),
  yeti: row("far", "whistle", "stomp", "snow", "one whistle, high up, then a footprint too big"),
  "olgoi-khorkhoi": row("water", "crackle", "rear", "sand", "comes up through the sand and kills from there"),
  manticore: row("brush", "growl", "circle", "sparks", "a man's face, too many teeth, and a tail that shoots"),
  roc: row("above", "caw", "stomp", "dust", "the sky goes dark, and it is a bird"),
  tikbalang: row("behind", "whinny", "circle", "leaves", "leads you round the same path again"),
  // Oceania
  bunyip: row("water", "drum", "shiver", "spray", "booms in the billabong after dark"),
  ropen: row("above", "shriek", "glide", "lights", "a slow light over the water"),
  "drop-bear": row("above", "growl", "stomp", "leaves", "drops on whoever did not look up"),
};
/** The row a creature comes in by; `wild-` ones are the same creature. */
export const entranceOf = (id: string): Entrance | undefined => ENTRANCES[id.replace(/^wild-/, "")];

/** Who is coming in and who it is coming at: where each stands when the fight starts, and how tall and round. */
export interface Ring {
  foe: { pos: Vec3; tall: number; round: number };
  you: { pos: Vec3; tall: number; round: number };
  /** The picture's width over its height: a phone held up gets a wider lens and stays nearer the line. */
  aspect: number;
}
/** The creature at one second of its entrance. */
export interface Entering {
  id: string; row: Entrance;
  /** Seconds into the whole version, and how long that is. */
  t: number; seconds: number;
  at: Vec3; yaw: number;
  /** Nose up, and a lean, in radians about its feet; `spin` is a roll end over end about its middle. */
  pitch: number; roll: number; spin: number;
  fly: boolean; shown: boolean;
  /** Its legs go with the ground it covers; without this it slides. */
  walks: boolean;
  /** How far through its signature blow, 0 to 1, or null. */
  blow: number | null;
  /** Where it stops, how wide its pool is (0: none), and how dark its shadow lies there (0 to 1). */
  mark: Vec3; pool: number; shadow: number;
  /** What comes off it (`air`): from this second to that. */
  puffs: readonly (readonly [from: number, to: number])[];
}

/** How long it runs once you have met it. */
export const ENTRANCE_SHORT = 1.5;
/** Seconds of its three shots: the way in, the face, the blow. */
const SHOTS: Record<Way, readonly [number, number, number]> = {
  brush: [1.7, 1.5, 1.7], above: [1.8, 1.4, 1.7], water: [2.1, 1.5, 1.7], still: [2.3, 1.6, 1.7], far: [2.5, 1.7, 1.8], behind: [2.2, 1.6, 1.7],
};
export const entranceSeconds = (id: string) => { const r = entranceOf(id); return r ? SHOTS[r.way].reduce((a, b) => a + b, 0) : 0; };

/** Heard on the way in, before its own voice. */
const HEARD: Record<Way, readonly (readonly [at: number, what: Sound])[]> = {
  brush: [[0, "rustle"], [0.55, "snap"], [1, "tap"], [1.2, "tap"], [1.4, "tap"]],
  above: [[0, "wind"], [0.7, "wing"], [1.8, "thump"]],
  water: [[0, "drain"], [1.1, "splash"], [2.1, "pour"]],
  still: [[0, "wind"], [1.6, "snap"]],
  far: [[0, "wind"], [0.5, "thump"], [1.2, "thump"], [1.9, "thump"], [2.6, "thump"]],
  behind: [[0, "breath"], [1.5, "snap"], [2.4, "tap"], [2.8, "tap"]],
};
/** What `id`'s entrance sounds like, by the second of the whole version. */
export function entranceSounds(id: string): readonly (readonly [at: number, what: Sound])[] {
  const r = entranceOf(id);
  if (!r) return [];
  const [a, b] = SHOTS[r.way];
  return [...HEARD[r.way], [a + 0.3, r.voice], [a + b + 0.55, "clap"], [a + b + 0.6, r.voice]];
}

const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const mix = (a: Vec3, b: Vec3, k: number): Vec3 => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
/** A bend from a to c pulled toward b. */
const bend = (a: Vec3, b: Vec3, c: Vec3, k: number) => mix(mix(a, b, k), mix(b, c, k), k);
const heading = (a: Vec3, b: Vec3) => Math.atan2(b.z - a.z, b.x - a.x);
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** `id`'s entrance: its poses (`pose`) and its cameras. `still` (reduced motion): one held camera, and the creature comes to it. */
export function staged(id: string, ring: Ring, still = false) {
  const r = entranceOf(id);
  if (!r) return null;
  const { foe, you, aspect } = ring, [a, b, c] = SHOTS[r.way], seconds = a + b + c, end = a + b, side = hash(id) % 2 ? 1 : -1, tallScreen = aspect < 1;
  const d = Math.hypot(you.pos.x - foe.pos.x, you.pos.z - foe.pos.z) || 1, fx = (you.pos.x - foe.pos.x) / d, fz = (you.pos.z - foe.pos.z) / d;
  /** A spot `n` metres from you toward it, `s` to the side, `h` up: you are 0. */
  const p = (n: number, s: number, h = 0): Vec3 => ({ x: you.pos.x - fx * n - fz * s * side, y: h, z: you.pos.z - fz * n + fx * s * side });
  const H = foe.tall, S = Math.max(H, 0.75), Y = you.tall, wide = tallScreen ? 0.5 : 1, lens = (deg: number) => tallScreen ? Math.min(66, deg * 1.45) : deg;
  // it stops this near: close enough to be in your face, never through you
  const near = Math.min(d, you.round + foe.round + 1.3 + H * 0.75), mark = p(near, 0), facing = heading(mark, you.pos);

  /** Where its feet are, before its habit. */
  const path = (t: number): Vec3 => {
    const k = clamp(t / a, 0, 1), on = clamp((t - a) / b, 0, 1);
    switch (r.way) {
      case "brush": return t < a ? bend(p(16, 9), p(9, 5), p(near + 1.8, -2.4), k ** 0.72) : bend(p(near + 1.8, -2.4), p(near + 1, -2.2), mark, smooth(on * 1.25));
      case "above": { const fall = clamp((t - a * 0.2) / (a * 0.8), 0, 1), from = p(near + 7, 5, 9 + H); return { ...mix(from, mark, fall), y: (9 + H) * (1 - fall ** 1.7) }; }
      case "water": { const up = t < a ? 0.36 * smooth((k - 0.45) / 0.55) : lerp(0.36, 1, smooth(on * 2.2)); return { ...mark, y: -(1 - up) * H * 1.15 }; }
      case "still": return t < a ? p(near + 5.5, -2.6 * wide) : mark;
      case "far": return t < a ? mix(p(17, -3.6 * wide), p(near + 3.6, -1.1 * wide), k) : mix(p(near + 1.6, 0), mark, smooth(on * 1.4));
      case "behind": return t < a ? mix(p(-9.5, -2.6 * wide), p(-3.4 - H * 0.5, -1.5 * wide - H * 0.2), smooth(k)) : bend(p(-2.6, -2.4 - H * 0.4), p(near * 0.5, -2.6 - H * 0.4), mark, smooth(on));
    }
  };
  const moving = (t: number) => { const q = path(t - 0.04), w = path(t + 0.04); return Math.hypot(w.x - q.x, w.z - q.z) > 0.012 ? heading(q, w) : null; };
  const gone: readonly (readonly [number, number])[] = r.habit === "vanish" ? [[a * 0.5, a * 0.72], [a + 0.55, a + 0.75]] : [];

  function pose(at: number): Entering {
    const t = clamp(at, 0, seconds), inA = t < a, u = clamp((t - a) / b, 0, 1), w = clamp((t - end) / c, 0, 1), goes = moving(t), beat = Math.sin(Math.PI * clamp(u * 1.15, 0, 1));
    let q = path(t), yaw = goes ?? facing, pitch = 0, roll = 0, spin = 0, walks = true;
    if (r!.way === "still" && inA) yaw = facing + 1.9 * side; // its back half to you: a shape you take for something else
    if (r!.way === "above" || r!.way === "water") yaw = facing;
    if (!inA) yaw = turn(yaw, facing, smooth((u - 0.45) / 0.4));
    const lift = (h: number) => { q = { ...q, y: q.y + h }; };
    const onFoot = r!.way !== "above" || !inA;
    switch (r!.habit) {
      case "roll": { const far = Math.hypot(q.x - mark.x, q.z - mark.z); spin = -(far / Math.max(0.3, H * 0.5)) * (t < end - 0.15 ? 1 : 0); walks = false; break; }
      case "backwards": yaw += Math.PI * (1 - smooth((t - end + 0.35) / 0.3)); break;
      case "hop": if (onFoot && goes !== null) lift(Math.abs(Math.sin(t * 7.5)) * (0.18 + H * 0.35)); else if (u < 1) lift(Math.abs(Math.sin(u * Math.PI * 2)) * H * 0.16); break;
      case "shiver": roll = Math.sin(t * 38) * 0.045 * beat; pitch = 0.08 * beat; break;
      case "rear": pitch = 0.42 * beat; break;
      case "sway": roll = Math.sin(t * 2.3) * 0.13; yaw += Math.sin(t * 1.5) * 0.12; break;
      case "flop": if (!inA) { roll = 1.25 * (1 - smooth(w * 4)); lift(Math.abs(Math.sin(u * Math.PI * 3)) * (0.25 + H * 0.5) * (1 - w)); } break;
      case "circle": if (!inA && w === 0) { const o = (1 - smooth(u * 1.15)) * 2.4, far = 0.4 + S * 0.9, was = q; q = { x: was.x + Math.cos(facing + o * side) * far * Math.min(1, o), y: was.y, z: was.z + Math.sin(facing + o * side) * far * Math.min(1, o) }; yaw = turn(facing, facing + Math.PI / 2 * side, Math.min(1, o)); } break;
      case "bow": pitch = -0.38 * beat; break;
      case "tilt": roll = 0.24 * smooth((u - 0.2) / 0.3) * (1 - smooth(w * 5)) * side; break;
      case "glide": walks = false; lift(0.1 + 0.05 * Math.sin(t * 2)); break;
      case "ram": pitch = -0.2 * smooth(t / a) * (1 - w); break;
      case "stomp": if (!inA) lift(Math.max(0, Math.sin(u * Math.PI * 2)) * (0.1 + H * 0.12)); break;
      case "prowl": pitch = -0.07; lift(0); break;
      case "vanish": break;
    }
    const blow = w > 0 ? clamp(w * 1.08, 0, 0.98) : null;
    const strike = w > 0 ? Math.sin(Math.PI * clamp((w - 0.24) / 0.5, 0, 1)) : 0; // its weight goes at you with the blow
    if (strike) q = { x: q.x + fx * strike * 0.55, y: q.y, z: q.z + fz * strike * 0.55 };
    // whatever its path and its habit made of it, it goes round you
    const ox = q.x - you.pos.x, oz = q.z - you.pos.z, off = Math.hypot(ox, oz) || 1, room = you.round + foe.round + 0.4;
    if (off < room) q = { x: you.pos.x + (ox / off) * room, y: q.y, z: you.pos.z + (oz / off) * room };
    const falls = r!.way === "above" && inA;
    return {
      id, row: r!, t, seconds, at: q, yaw, pitch, roll, spin, fly: falls && t < a - 0.1, shown: !gone.some(([from, to]) => t >= from && t < to) && !(falls && t < a * 0.12), walks, blow, mark,
      pool: r!.way === "water" ? (0.8 + foe.round * 2 + H * 0.3) * smooth(t / 0.9) : 0,
      shadow: r!.way === "above" ? smooth(t / a) * (1 - smooth((t - a) / 0.3)) : 0,
      puffs: [[r!.way === "above" ? a * 0.55 : 0.25, a], [a + 0.15, end - 0.1], [end + 0.35, end + 1.1]],
    };
  }

  // the three cameras: the way in with you close in front, its face, and its blow over your shoulder
  const head = (t: number, h = 0.7): Vec3 => { const q = pose(t).at, up = pose(t); return { x: q.x + Math.cos(up.yaw) * H * 0.35, y: Math.max(0.15, q.y + H * h), z: q.z + Math.sin(up.yaw) * H * 0.35 }; };
  const back = 1.5 + Y * 1.15;
  const wayIn: Record<Way, Shot> = {
    brush: (u) => ({ from: p(-back - 0.4, 1.15 * wide, 0.42 + Y * 0.12), at: mix(p(near + 6, 2), head(u * a), 0.8), fov: lens(lerp(25, 38, u)) }),
    above: (u) => ({ from: p(-back - 1.2, 1.3 * wide, 0.5), at: mix(p(near + 1, 0, 1.4), head(u * a, 0.5), 0.8), fov: lens(lerp(40, 44, u)), roll: 0.05 * side }),
    water: (u) => ({ from: p(-back * 0.8 + 0.5 * u, 2 * wide, 0.45 + Y * 0.6), at: p(near, 0.2 * wide, 0.12 + H * 0.2 * u), fov: lens(lerp(40, 33, u)) }),
    still: (u) => ({ from: p(-back - 0.6, lerp(2.5, 1.7, u) * wide, 0.5 + Y * 0.6), at: p(near + 5, lerp(0.6, -1.5, u) * wide, 0.5 + H * 0.4), fov: lens(lerp(38, 31, u)) }),
    far: (u) => ({ from: p(-back - 1.2, 2.1 * wide, 0.4 + Y * 0.5), at: mix(p(near + 6, -1.2 * wide, 0.6 + H * 0.45), head(u * a, 0.5), 0.7), fov: lens(clamp(17 + H * 5, 20, 30)) }),
    behind: (u) => ({ from: p(1.9 + Y * 1.1, 0.75 * wide, 0.35 + Y * 0.62), at: p(-1.5, -0.55 * wide, 0.2 + Math.max(Y * 0.62, H * 0.42)), fov: lens(lerp(44, 38, u)) }),
  };
  const face: Shot = (u) => {
    const t = a + u * b, to = head(t, 0.72), e = pose(t), q = r.way === "behind" || r.way === "brush" ? turn(e.yaw, facing, 0.5) : facing, off = (0.62 - 0.22 * u) * side * (tallScreen ? 0.6 : 1), far = (0.7 + S * 1.05) * (1.12 - 0.14 * u) + foe.round * 0.6;
    return { from: { x: to.x + Math.cos(q + off) * far, y: Math.max(0.22, H * (r.way === "far" ? lerp(0.16, 0.5, smooth(u * 1.6)) : 0.55)), z: to.z + Math.sin(q + off) * far }, at: to, fov: lens(38) };
  };
  const blow: Shot = (u) => {
    const kick = Math.sin(Math.PI * clamp((u - 0.28) / 0.25, 0, 1)) * 0.12;
    // off your shoulder far enough that you never stand in front of it: you low on one side, all of it on the other
    return { from: p(-back * lerp(0.8, 0.66, smooth(u)) - H * 0.25, (1.9 + Y * 0.35 + H * 0.2) * (tallScreen ? 0.8 : 1), 0.35 + Y * 0.75 + kick), at: p(near * 0.86, (tallScreen ? 0.05 : 0.3) + H * 0.05, 0.1 + H * 0.5), fov: lens(clamp(20 + H * 9, 26, 46)), roll: kick * 0.25 * side };
  };
  const held: Shot = () => ({ from: p(-back - 1.6, 1.7 * wide, 0.8 + Y), at: p(near + 1, 0, 0.3 + H * 0.45), fov: lens(46) });
  const film = still ? reel([{ seconds, shot: held }], { handBack: 0 }) : reel([{ seconds: a, shot: wayIn[r.way] }, { seconds: b, shot: face }, { seconds: c, shot: blow }], { handBack: 0 });
  return { row: r, seconds, pose, film };
}

/** `id`'s entrance as a scene, whole or (`short`) the end of it; null when it has no row. Any key skips it; its case file follows. */
export function entrance(id: string, ring: Ring, o: { short?: boolean; still?: boolean } = {}): Scene | null {
  const s = staged(id, ring, o.still);
  if (!s) return null;
  const from = o.short ? s.seconds - ENTRANCE_SHORT : 0, seconds = s.seconds - from;
  return {
    id: "entrance", seconds, skip: true, hold: true, bars: 1, tape: 0, freeze: 0, lines: [],
    enter: (t) => s.pose(from + t),
    shot: (t) => { const f = s.film.at(from + t); return { from: f.from, at: f.at, mix: 1, fov: f.fov, roll: f.roll }; },
    look: (t) => ({ dip: Math.max(0, 1 - t / 0.18), speed: o.still ? 0 : 0.7 * Math.max(0, 1 - Math.abs(from + t - (s.seconds - 1.05)) / 0.35) }),
  };
}
