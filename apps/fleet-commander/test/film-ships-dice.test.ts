// A film ship is drawn twice, near and far. Both have to roll the same dice, or her plates, patches and lids change
// places in the middle of a shot, when the camera is far enough away for the far one to take over.
import { expect, test } from "bun:test";
import { canopied } from "../src/cinema/ships/canopy.ts";
import { graft, runt } from "../src/cinema/ships/graft.ts";
import { hive } from "../src/cinema/ships/hive.ts";
import { Kit } from "../src/cinema/ships/kit.ts";
import { sniper } from "../src/cinema/ships/sniper.ts";

const HULLS: Record<string, (k: Kit) => void> = { cruiser: graft, corvette: runt, sniper, carrier: hive, destroyer: (k) => canopied(k, "destroyer"), dreadnought: (k) => canopied(k, "dreadnought") };
/** The next chance once she is all drawn: the same only if every one before it was. */
const after = (draw: (k: Kit) => void, detail: 1 | 2) => { const k = new Kit(41, detail); draw(k); return k.r(); };

for (const [name, draw] of Object.entries(HULLS)) test(`${name}: the far ship is the near one, plate for plate`, () => { expect(after(draw, 1)).toBe(after(draw, 2)); });
