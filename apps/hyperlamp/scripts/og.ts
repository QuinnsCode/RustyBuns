// Renders every joke in og-phrases.json to public/og/NNN.jpg, one share card each; the Worker picks one per request.
// Run on a Mac after changing the jokes: rsvg-convert (Homebrew librsvg) draws, sips makes the JPEG, and pango has to
// find Syne through fontconfig: PANGOCAIRO_BACKEND=fc FONTCONFIG_FILE=<a fonts.conf with Syne's folder> bun scripts/og.ts
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { card, W, H } from "./og-card";
import phrases from "./og-phrases.json";

const out = join(import.meta.dir, "..", "public", "og");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args);
  if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr}`);
}

phrases.forEach((phrase, i) => {
  const name = join(out, String(i + 1).padStart(3, "0"));
  writeFileSync(`${name}.svg`, card(i, phrase));
  run("rsvg-convert", ["-w", String(W), "-h", String(H), "-o", `${name}.png`, `${name}.svg`]);
  // Quality 40 keeps a card near 50 KB with no visible loss on the black ground.
  run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "40", `${name}.png`, "--out", `${name}.jpg`]);
  rmSync(`${name}.svg`);
  rmSync(`${name}.png`);
});
console.log(`${phrases.length} cards in ${out}`);
