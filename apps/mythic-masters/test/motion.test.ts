// What the motion lab (scripts/motion.ts) once caught an eye on, played again: legs that folded up into the belly, and a
// blow that jerked the whole back, a foot or an arm to a new pose in one frame.
import { expect, test } from "bun:test";
import { beast, lab } from "../scripts/motion.ts";
import { CLIPS } from "../scripts/studio-clips.ts";

const played = async (id: string, clip: string) => lab(await beast(id), id, CLIPS.filter((c) => c.id === clip))[0]!;

for (const [id, clip, most] of [["squonk", "backstep", 0.17], ["nue", "run", 0.12], ["wolpertinger", "walk", 0.11], ["teakettler", "heavy", 0.13]] as const)
  test(`the ${id}'s legs stay out of its belly: ${clip}`, async () => { expect((await played(id, clip)).into).toBeLessThan(most); });

for (const id of ["jersey-devil", "agropelter", "sasabonsam"])
  test(`a strong blow doesn't snap the ${id} into its next pose`, async () => { expect((await played(id, "struck")).pop).toBeLessThan(1.8); });
