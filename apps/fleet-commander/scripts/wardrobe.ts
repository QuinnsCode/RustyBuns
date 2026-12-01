// Fleet Commander's wardrobe (src/story/wardrobe.json): the Meshy prompts for a person and their uniform.
//
//   bun run wardrobe                                  who wears what, and every uniform
//   bun run wardrobe cast.admiral                     their prompt, and their uniform on a mannequin
//   bun run wardrobe admiral uni.navy.command         the same person tried in another uniform
//
// Nothing is changed. To re-dress someone, edit "wears" on their line in wardrobe.json.
import { help } from "../../../scripts/help.ts";
import { prompts, wardrobe } from "../src/story/wardrobe.ts";

help(import.meta.path);
const [who, uniform] = process.argv.slice(2);
if (!who) {
  for (const p of wardrobe.people) console.log(`${p.id.padEnd(24)}${p.wears}`);
  console.log(`\n${wardrobe.uniforms.map((u) => u.id).join("\n")}`);
} else {
  try {
    const out = prompts(wardrobe, who, uniform);
    console.log(`Person:\n${out.person}\n\nMannequin:\n${out.mannequin}`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
