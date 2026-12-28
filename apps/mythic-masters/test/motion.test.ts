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

test("legs held out of the belly don't make the nue jerk as it dashes", async () => { expect((await played("nue", "dash")).pop).toBeLessThan(1); });

test("the hodag's teeth, mouth and eyes turn with its head alone, the same on both sides", async () => {
  const { model, rig, sheet } = await beast("hodag"), head = sheet.names!.indexOf("head");
  for (const p of model.parts) {
    if (Array.isArray(p.material) || !/^(fang|mouth|eye|pupil)$/.test(p.material.name)) continue;
    for (let v = p.start * 4; v < (p.start + p.count) * 4; v += 4) {
      let own = 0;
      for (let n = 0; n < 4; n++) if (rig.skinIndex[v + n] === head) own += rig.skinWeight[v + n]!;
      expect(own, p.material.name).toBeGreaterThan(0.99);
    }
  }
});
