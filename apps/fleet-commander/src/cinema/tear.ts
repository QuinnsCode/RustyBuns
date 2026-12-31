// Where a broken ship is torn. The one line for her hull, her lamps and her shadow, and for both kinds of hull (the game's
// own and the film ships'): cut by different lines, one shows through the other.
import { NOISE } from "../view/hazard-glsl.ts";

/** The most holes that put a ship's cabins out. */
export const HOLES = 12;

/** Wants `uKeep` (hull metres along x this piece keeps), `uLen` (the ship's length) and `vHull` declared before it.
 *  `inside(p)`: metres inside the piece's nearer torn end, negative where it is torn away. */
export const TEAR = /* glsl */ `
${NOISE}
/* The line strays far along her: one side goes well before the other, and plate tears in long strips that end in points. It
   hardly changes along x, or it would leave islands of plate hanging off the end. */
float torn(vec3 p){ vec3 q = p / uLen * vec3(.12, 1., 1.); float strip = abs(vnoise(q * 34. + 5.) * 2. - 1.), sliver = abs(vnoise(q * 95. + 9.) * 2. - 1.);
  return (vnoise(q * 9.) - .5) * uLen * .11 + (strip - .5) * uLen * .06 + (sliver - .5) * uLen * .025 + (vnoise(p * 240. / uLen) - .5) * uLen * .006; }
float inside(vec3 p){ float x = p.x + torn(p), end = min(x - uKeep.x, uKeep.y - x); if (end >= 0.) return end;
  /* The frame under the plate holds on longer: stringers along her, each snapped at its own length, and hoops across them. */
  vec3 n = abs(normalize(cross(dFdx(vHull), dFdy(vHull)))); if (n.x > .8) return end;
  float cell = uLen * .013, across = (n.y > n.z ? p.z : p.y) / cell, reach = uLen * .05 * h13(vec3(floor(across), n.y > n.z ? 1. : 2., uKeep.x > -9e4 ? 3. : 4.));
  float stringer = step(.76, fract(across)), hoop = step(.84, fract(p.x / cell * .55)) * step(-reach * .6, end);
  return end + reach > 0. && max(stringer, hoop) > 0. ? end + reach : end; }
`;
