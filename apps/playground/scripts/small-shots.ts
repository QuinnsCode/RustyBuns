// `bun run small-shots`: a phone-size copy of every picture in public/shots/ (public/shots/sm/, longest side 280 px, JPEG 60),
// which the walk-in store's low tier loads instead (quality.ts `shots`). A phone draws covers at half size, so the full
// 540x720 key art is four times the pixels it can show, and on a slow line it is most of the wait. Uses macOS's sips, as
// card-shots runs on a Mac; rerun it after card-shots (the test fails when a picture has no small copy).
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../public/shots"), sm = join(dir, "sm");
mkdirSync(sm, { recursive: true });
let made = 0;
for (const f of readdirSync(dir).filter((f) => f.endsWith(".jpg"))) {
  const src = join(dir, f), out = join(sm, f);
  try { if (statSync(out).mtimeMs >= statSync(src).mtimeMs) continue; } catch { /* not made yet */ }
  const r = Bun.spawnSync(["sips", "-Z", "280", "-s", "format", "jpeg", "-s", "formatOptions", "60", src, "--out", out], { stdout: "ignore", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`sips failed on ${f}: ${r.stderr.toString()}`);
  made++;
}
console.log(`${made} small shot${made === 1 ? "" : "s"} made in public/shots/sm`);
