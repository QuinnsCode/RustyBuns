// Makes the grand piano's files for the sampler (#7998) from the Salamander Grand Piano V3 (CC BY 3.0, SAMPLES.md):
// each zone src/sampler/library.ts names, cut to its kept length with a half-second fade, as 16-bit 48 kHz WAV.
// The source FLACs download once into <out>/src. Needs ffmpeg. Nothing goes in the repo.
//   bun apps/fm-daw/scripts/grand-samples.ts <out dir>            make them (about 130 MB, 180 files)
//   bun apps/fm-daw/scripts/grand-samples.ts <out dir> --upload   then put them in the fm-daw-samples bucket (the owner's Cloudflare login)
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { GRAND, keepSeconds, noteName, zones } from "../src/sampler/library.ts";

const SOURCE = "https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/master/Samples/";
const BUCKET = "fm-daw-samples";
const FADE = 0.5;

const [out, flag] = process.argv.slice(2);
if (!out) { console.error("usage: grand-samples.ts <out dir> [--upload]"); process.exit(1); }
const src = join(out, "src"), lib = join(out, GRAND.id);
mkdirSync(src, { recursive: true });
mkdirSync(lib, { recursive: true });

function run(cmd: string[]) {
  const r = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`${cmd[0]} failed: ${r.stderr.toString().slice(-400)}`);
}

let bytes = 0;
for (const z of zones(GRAND)) {
  const name = `${noteName(z.root)}${GRAND.layers[z.layer]!.takes[z.take]}.flac`, from = join(src, name), to = join(lib, z.file);
  if (!existsSync(from)) {
    const r = await fetch(SOURCE + encodeURIComponent(name));
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    await Bun.write(from, await r.arrayBuffer());
  }
  if (!existsSync(to)) {
    const keep = keepSeconds(GRAND, z.root);
    run(["ffmpeg", "-loglevel", "error", "-y", "-i", from, "-t", keep.toFixed(3), "-af", `afade=t=out:st=${(keep - FADE).toFixed(3)}:d=${FADE}`, "-ar", "48000", "-c:a", "pcm_s16le", to]);
  }
  bytes += statSync(to).size;
}
console.log(`${zones(GRAND).length} files in ${lib}, ${(bytes / 1e6).toFixed(0)} MB`);

if (flag === "--upload") {
  for (const z of zones(GRAND)) {
    run(["bunx", "wrangler", "r2", "object", "put", `${BUCKET}/${GRAND.id}/${z.file}`, "--file", join(lib, z.file), "--content-type", "audio/wav", "--remote"]);
    console.log(`up: ${GRAND.id}/${z.file}`);
  }
}
