// The secret societies' words and puzzles (#7566): one content/society-<id>.json each, read through one guard. A new
// region's lodge is a new file and one import line below; lodges.ts does the rest. No three.js, no DOM, and nothing
// from poi.ts, which reads SOCIETY_REGIONS to know which regions give a landmark slot to a lodge.
import { arr, Bad, int, num, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import saltEmber from "../../content/society-salt-ember.json";
import bellFounders from "../../content/society-bell-founders.json";

/** What a lodge looks like on the open ground: nothing much. lodge-view.ts draws each. */
export const FRONTS = ["cellar", "blind", "well"] as const;
/** The things a puzzle is made of, each something you walk up to: a lantern lights, a bell rings, a crank turns. */
export const THINGS = ["lantern", "bell", "crank"] as const;

const Thing = obj({
  id: str(20, { re: /^[a-z]+$/ }), name: str(40), kind: oneOf(THINGS),
  /** Where it stands, in the lodge's own metres: the door at 0, 0, the open ground toward +z. */
  at: arr(num(-12, 12), 2, { min: 2 }),
});
const Shape = obj({
  id: str(30, { re: /^[a-z-]+$/ }),
  n: int(1, 64),
  name: str(60), want: str(200),
  front: oneOf(FRONTS),
  /** One line on what you see from outside, and the society's sign: the puzzle's answer, if you read it. */
  looks: str(200), sign: str(200),
  puzzle: obj({
    things: arr(Thing, 4, { min: 2 }),
    /** The things' ids in the order the sign shows. */
    order: arr(str(20), 4, { min: 2 }),
    /** `{thing}` is filled in with the thing's name. */
    step: str(200), wrong: str(200), open: str(300),
  }),
  members: arr(obj({ id: str(20), who: str(30), line: str(300) }), 3, { min: 2 }),
  quest: str(200),
  token: obj({ name: str(40), about: str(200) }),
});
export type Society = Of<typeof Shape>;
export type Thing = Of<typeof Thing>;

/** Reads one society file. Throws on the wrong shape, and on an order that is not every thing once. */
export function Society(v: unknown): Society {
  const s = Shape(v), ids = s.puzzle.things.map((t) => t.id);
  if (s.puzzle.order.length !== ids.length || new Set(s.puzzle.order).size !== ids.length || !s.puzzle.order.every((o) => ids.includes(o)))
    throw new Bad(`${s.id}: the puzzle's order must name every thing once`);
  return s;
}

/** Every society with a lodge, one region each. A broken file fails loudly here, at load. */
export const SOCIETIES: readonly Society[] = [saltEmber, bellFounders].map(Society);
/** The regions that give one landmark slot to a lodge. */
export const SOCIETY_REGIONS: ReadonlySet<number> = new Set(SOCIETIES.map((s) => s.n));
