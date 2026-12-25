// The animations a story scene's `clips` may name, as data with no DOM and no three.js: which asset can play what is
// asked by `bun run scene check` and by Stage's server, and the page builds the same keys into clips (stage.ts).
// Every asset but the war stage can also be moved ("move" in the file).
//
// A GLB that takes a placeholder's place brings its own animations by these names.
import type { ClipSpec } from "@rustybuns/util/lab/shotlist";
import ASSETS from "./assets.json";

type Key = readonly [second: number, x: number, y: number, z: number];
export interface StoryClip extends ClipSpec {
  /** A part's turn at each key, degrees (x, then y, then z). */
  turns?: { readonly [part: string]: readonly Key[] };
  /** How far a part is from where it was built at each key, metres. */
  moves?: { readonly [part: string]: readonly Key[] };
}

/** The crew's, on the shared human's bones (@rustybuns/models/human: `R` is their own right). */
const CREW: { readonly [clip: string]: StoryClip } = {
  /** The right hand to the brow, elbow out, held. */
  salute: { seconds: 2, mask: "upper", fade: 0.35, turns: {
    armR: [[0, -77, 55, -69], [2, -77, 55, -69]], foreR: [[0, -119, 0, 0], [2, -119, 0, 0]], handR: [[0, 0, 0, 0], [2, 0, 0, 0]],
  } },
  /** The right arm out straight ahead, dropping a little on the beat, as an order is given. */
  point: { seconds: 1.6, mask: "upper", fade: 0.3, turns: {
    armR: [[0, -100, 31, 7], [0.3, -86, 31, 7], [1.6, -88, 31, 7]], foreR: [[0, -40, 0, 0], [0.3, -10, 0, 0], [1.6, -14, 0, 0]], handR: [[0, 0, 0, 0], [1.6, 0, 0, 0]],
  } },
  /** One nod. `times` for more. */
  nod: { seconds: 0.8, mask: "upper", fade: 0.15, turns: { head: [[0, 0, 0, 0], [0.3, 17, 0, 0], [0.8, 0, 0, 0]] } },
};

/** The hangar's doors: a leaf each side, built open (inside the walls) so a scene that never names them looks as it did. */
export const LEAF = 12.1;
const DOORS: { readonly [clip: string]: StoryClip } = {
  "doors.open": { seconds: 4, hold: true, moves: { doorL: [[0, LEAF, 0, 0], [4, 0, 0, 0]], doorR: [[0, -LEAF, 0, 0], [4, 0, 0, 0]] } },
  "doors.close": { seconds: 4, hold: true, moves: { doorL: [[0, 0, 0, 0], [4, LEAF, 0, 0]], doorR: [[0, 0, 0, 0], [4, -LEAF, 0, 0]] } },
};

const SHAPES: { readonly [id: string]: { readonly placeholder: { readonly shape: string } } } = ASSETS;
/** The clips asset `id` can play, or undefined when nothing it does comes from the scene file (the war stage's ships
 *  are its film's). */
export function clipsOf(id: string): { readonly [clip: string]: StoryClip } | undefined {
  const shape = Object.hasOwn(SHAPES, id) ? SHAPES[id]?.placeholder.shape : undefined;
  if (shape === undefined || shape === "war") return undefined;
  return shape === "figure" ? CREW : shape === "hangar" ? DOORS : {};
}
