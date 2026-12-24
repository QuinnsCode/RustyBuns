// The props by id, each a function of the kit (kit.ts), and how one is built at a detail level.
import type { BufferGeometry } from "three";
import { crabBoil, gator, pirogueRack, spoonbill, steamer, stiltCabin } from "./bayou.ts";
import { balancedRock, freightWagon, gasPump, lizard, roadrunner, windPump } from "./desert.ts";
import { mineCart, salamanders, still, tipple, trestle, turkey } from "./hollows.ts";
import { Kit } from "./kit.ts";
import { bellBuoy, gull, iceShanty, lighthouse, plover, shipwreck } from "./lakes.ts";
import { bateau, grayJay, hare, logJammer, logSled, rollway } from "./northwoods.ts";
import { armadillo, derrick, gristMill, hayWagon, quail, stormCellar } from "./ozarks.ts";
import { boxTurtle, charcoalKiln, cranberryCart, fireTower, heron, ironFurnace } from "./pines.ts";
import { axolotl, cuicuilco, monarchFir, toltecWarrior, trajinera } from "./valley.ts";
import { nurseLog, slug, sparTree, springboardStump, squirrel, steamDonkey } from "./rainforest.ts";

export const MODELS: Readonly<Record<string, (k: Kit) => void>> = {
  "fire-tower": fireTower, "iron-furnace": ironFurnace, "charcoal-kiln": charcoalKiln, "cranberry-cart": cranberryCart, heron, "box-turtle": boxTurtle,
  tipple, trestle, still, "mine-cart": mineCart, salamanders, turkey,
  "log-jammer": logJammer, rollway, "log-sled": logSled, bateau, "gray-jay": grayJay, hare,
  "spar-tree": sparTree, "nurse-log": nurseLog, "steam-donkey": steamDonkey, "springboard-stump": springboardStump, "banana-slug": slug, squirrel,
  lighthouse, shipwreck, "ice-shanty": iceShanty, "bell-buoy": bellBuoy, gull, plover,
  "wind-pump": windPump, "balanced-rock": balancedRock, "freight-wagon": freightWagon, "gas-pump": gasPump, roadrunner, "collared-lizard": lizard,
  steamer, "stilt-cabin": stiltCabin, pirogue: pirogueRack, "crab-boil": crabBoil, spoonbill, gator,
  "grist-mill": gristMill, derrick, "storm-cellar": stormCellar, "hay-wagon": hayWagon, armadillo, quail,
  cuicuilco, "toltec-warrior": toltecWarrior, trajinera, "monarch-fir": monarchFir, axolotl,
};
/** Prop `id` at detail `d` (0 close, 1 across a clearing, 2 far): its geometry, `living` when it has joints to move. */
export function build(id: string, d: 0 | 1 | 2, living = false): BufferGeometry {
  let seed = 7;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const k = new Kit(d, seed, living);
  MODELS[id]?.(k);
  return k.done(living ? 0 : 0.02);
}
