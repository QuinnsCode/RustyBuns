// The seeded rolls that decide who lives in a den, with no imports, so the room (src/net/dens.ts) checks a den against
// the same rolls the page draws it from without carrying the world (#3700). world.ts and view.ts use these too.

/** A number in [0, 1) for a grid point and a salt: the world's one source of chance. */
export function hash(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const DEN = 200;          // metres across a den
export const DEN_CHANCE = 0.4;   // of the dens on open, dry, playable ground, how many hold a creature
/** Salts of a den cell's rolls: whether it holds anyone, who (over the region's pool), and the level's spread. */
export const DEN_SALT = { holds: 41, who: 46, level: 47 } as const;

/** Where den cell `cx, cz`'s creature circles: somewhere in the middle half of the cell. */
export const denHead = (cx: number, cz: number): [number, number] => [(cx + 0.25 + 0.5 * hash(cx, cz, 42)) * DEN, (cz + 0.25 + 0.5 * hash(cx, cz, 43)) * DEN];

/** Where each playable region stands on the road (world.ts `road`, which journey.test.ts holds this to): no imports here. */
const ROAD = [1, 2, 3, 5, 4, 6, 7, 8, 9];
/** How strong the wild ones of region n are: a level either side of where its trail starts (journey.ts `baseLevel`,
 *  eight a place along the road), so a den's fight is worth having all the way down the road (#5973). */
export const wildLevel = (n: number, roll: number) => { const i = ROAD.indexOf(n); return 1 + 8 * (i < 0 ? n - 1 : i) + Math.floor(roll * 3); };
/** The most levels the cryptids you released in a region lift its wild ones (src/released.ts, #3031). */
export const LIFT_MAX = 4;

/** On a trail, a den holds one of its section's own wild ones, picked by the den's name, at the section's level or one up. */
export function sectionPick(den: string, wilds: readonly string[], level: number): { id: string; level: number } | undefined {
  if (!wilds.length) return undefined;
  let h = 0;
  for (const ch of den) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { id: wilds[h % wilds.length]!, level: level + (h % 3 === 0 ? 1 : 0) };
}

/** A night one out on a trail section keeps its den, but scary means stronger (#3779): it stands a level above the section's
 *  own wild ones plus its tier's lift (`lift`), or at its region's level (`own`) where that is higher. */
export const nightLevel = (own: number, lift: number, sectionLevel: number) => Math.max(own, sectionLevel + 1 + lift);

/** Salts of the rolls for the life along a trail section between its fights (src/world/trail-life.ts, #7207). */
export const LIFE_SALT = { busy: 61, deer: 62, fox: 63, shade: 64, camp: 65, truck: 66, litter: 67 } as const;
/** How much lives along section k of region n's trail: deer and foxes at the tree line, a far shape or two, maybe a
 *  campfire or a ranger's truck, and litter worth a look. A roll per section, so the same journey looks the same each
 *  time; some sections are busy and some quiet, but none is empty. */
export function sectionLife(n: number, k: number) {
  const r = (s: number) => hash(n, k, s), busy = 0.5 + r(LIFE_SALT.busy);
  return {
    deer: Math.round((1 + 3 * r(LIFE_SALT.deer)) * busy),
    fox: Math.round((0.6 + 2 * r(LIFE_SALT.fox)) * busy),
    shade: r(LIFE_SALT.shade) < 0.55 ? 1 : 0,
    camp: r(LIFE_SALT.camp) < 0.45 ? 1 : 0,
    truck: r(LIFE_SALT.truck) < 0.3 ? 1 : 0,
    litter: Math.round((1 + 3 * r(LIFE_SALT.litter)) * busy),
  };
}
