// Renders every joke in og-phrases.json to public/og/NNN.png, one share card each.
// Needs rsvg-convert and the Syne font through fontconfig: PANGOCAIRO_BACKEND=fc FONTCONFIG_FILE=<conf with Syne> bun scripts/og.ts
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { card, W, H } from "./og-card";
import phrases from "./og-phrases.json";

const out = join(import.meta.dir, "..", "public", "og");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
phrases.forEach((phrase, i) => {
  const name = String(i + 1).padStart(3, "0");
  const svg = join(out, `${name}.svg`);
  writeFileSync(svg, card(i, phrase));
  const run = spawnSync("rsvg-convert", ["-w", String(W), "-h", String(H), "-o", join(out, `${name}.png`), svg]);
  rmSync(svg);
  if (run.status !== 0) throw new Error(`rsvg-convert ${name}: ${run.stderr}`);
});
console.log(`${phrases.length} cards in ${out}`);
