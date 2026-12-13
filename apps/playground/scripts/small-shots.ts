// `bun run small-shots`: a phone-size copy of every picture in public/shots/ (public/shots/sm/, longest side 280 px, JPEG 60),
// which the walk-in store's low tier loads instead (quality.ts `shots`). A phone draws covers at half size, so the full
// 540x720 key art is four times the pixels it can show, and on a slow line it is most of the wait. Uses macOS's sips, as
// card-shots runs on a Mac (and runs this after it writes). It also writes shots.json, the pictures that exist, so the store
// asks only for those: an app with no `-tall` key art would otherwise cost a 404 round trip before its wide picture.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../public/shots"), sm = join(dir, "sm");
mkdirSync(sm, { recursive: true });
const shots = readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort();
let made = 0;
for (const f of shots) {
  const src = join(dir, f), out = join(sm, f);
  try { if (statSync(out).mtimeMs >= statSync(src).mtimeMs) continue; } catch { /* not made yet */ }
  const r = Bun.spawnSync(["sips", "-Z", "280", "-s", "format", "jpeg", "-s", "formatOptions", "60", src, "--out", out], { stdout: "ignore", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`sips failed on ${f}: ${r.stderr.toString()}`);
  made++;
}
// The store (store.ts) bundles shots.json; the flat wall in index.html carries the same list between its /*shots*/ markers.
writeFileSync(join(import.meta.dir, "../shots.json"), `${JSON.stringify(shots, null, 1)}\n`);
const page = join(import.meta.dir, "../public/index.html"), html = readFileSync(page, "utf8"), marks = /\/\*shots\*\/.*?\/\*\/shots\*\//;
if (!marks.test(html)) throw new Error("no /*shots*/ markers in public/index.html");
writeFileSync(page, html.replace(marks, () => `/*shots*/${JSON.stringify(shots)}/*/shots*/`));
console.log(`${made} small shot${made === 1 ? "" : "s"} made in public/shots/sm; shots.json lists ${shots.length}`);
