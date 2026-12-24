// Fleet Commander's wardrobe (src/story/wardrobe.json): the Meshy prompts for a person and their uniform.
//
//   bun run wardrobe                                  who wears what, and every uniform
//   bun run wardrobe cast.admiral                     their prompt, and their uniform on a mannequin
//   bun run wardrobe admiral uni.navy.command         the same person tried in another uniform
//   bun run wardrobe lineup                           the cast side by side at one height line, in the browser:
//                                                     __cast.show({ style: false }) has them as people measure
//
// Nothing is changed. To re-dress someone, edit "wears" on their line in wardrobe.json.
import { help } from "../../../scripts/help.ts";
import lineup from "./lineup/index.html";
import { prompts, wardrobe } from "../src/story/wardrobe.ts";

help(import.meta.path);
const [who, uniform] = process.argv.slice(2);
if (!who) {
  for (const p of wardrobe.people) console.log(`${p.id.padEnd(24)}${p.wears}`);
  console.log(`\n${wardrobe.uniforms.map((u) => u.id).join("\n")}`);
} else if (who === "lineup") {
  console.log(`the cast on ${Bun.serve({ port: Number(process.env.PORT ?? 0), routes: { "/": lineup } }).url}`);
} else {
  try {
    const out = prompts(wardrobe, who, uniform);
    console.log(`Person:\n${out.person}\n\nMannequin:\n${out.mannequin}`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
