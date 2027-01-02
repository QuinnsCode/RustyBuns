// Shoots the trailer: opens the game on its own dev server at each park, hands its ride to stage.ts, steps the film one
// frame at a time in headless Chrome, makes the score and puts them together as out/skate-tech-park-trailer.mp4 (1080p, 30 fps).
//   bun apps/skate-tech-park/trailer/shoot.ts                 the whole film
//   bun apps/skate-tech-park/trailer/shoot.ts --stills        the middle of every shot, and out/sheet.jpg of them all
//   bun apps/skate-tech-park/trailer/shoot.ts --at 1,2.5,27   just these seconds
//   bun apps/skate-tech-park/trailer/shoot.ts --frames        every frame, and what each showed, into out/frames (no ffmpeg needed)
//   FILM_FRAMES=<folder> bun .../shoot.ts                     joins frames another Mac shot with --frames, opening no browser
// To put it on eqosys too, run `bun scripts/trailers.ts skate-tech-park/trailer` at the repo root, which runs this first.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arr, bool, check, obj, str } from "@rustybuns/util/guard";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { score } from "./score.ts";
import { placeOf, TAKES, takeAt, type Seen } from "./stage.ts";
import { TIMELINE as T } from "./timeline.ts";

const dir = import.meta.dir, out = join(dir, "out"), shot = process.env.FILM_FRAMES, frames = shot ?? join(out, "frames");
const args = process.argv.slice(2), at = args.indexOf("--at");
const some = at >= 0 ? args[at + 1]!.split(",").map(Number) : args.includes("--stills") ? TAKES.map((t) => t.start + t.seconds / 2) : null;
const times = some ?? Array.from({ length: Math.round(T.length * T.fps) }, (_, i) => i / T.fps);

/** What each frame showed, kept beside the frames: the score lays the board's clacks by it. */
const seenFile = join(frames, "seen.json"), SeenList = arr(obj({ air: bool(), grind: bool(), bail: bool(), trick: str(200, { min: 0 }) }), 10_000);

async function shootFrames(): Promise<Seen[]> {
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  /** The film in stretches of whole shots in one park, a hundred frames or so each; a few tabs of the one Chrome take one after another. */
  const stretches: { park: string; list: { t: number; i: number }[] }[] = [];
  for (const [i, t] of times.entries()) {
    const take = takeAt(t), park = placeOf(take.ride), open = stretches.findLast((s) => s.park === park), cut = i === 0 || takeAt(times[i - 1]!) !== take;
    if (open && !(cut && open.list.length > 60)) open.list.push({ t, i }); else stretches.push({ park, list: [{ t, i }] });
  }
  stretches.sort((a, b) => b.list.length - a.list.length);
  const seen: Seen[] = [], TABS = 4;
  const site = await startVite(join(dir, "..")), { cdp, stop } = await launchChrome(["--mute-audio", "--window-size=1920,1200"]); // a window under the film's size is sometimes caught tiled
  try {
    const t0 = performance.now(), secs = () => ((performance.now() - t0) / 1000).toFixed(0);
    const shootPark = async (park: string, list: { t: number; i: number }[]) => {
      const tab = await openTab(cdp, { w: 1920, h: 1080 });
      await load(cdp, tab, new URL(`?level=${park}&quality=high&nosweep`, site.url).href, 1500);
      await waitFor(tab, "the game", "!!window.skateTechPark");
      for (let k = 0; k < 40 && tab.pending.size; k++) await Bun.sleep(250); // the models that dress the park
      await tab.eval(`import("/trailer/stage.ts").then(async (m) => { window.filmFrame = await m.mount(skateTechPark.film(), ${JSON.stringify(park)}); })`);
      let drawn = 0; const from = performance.now();
      for (const { t, i } of list) {
        const a = performance.now(); seen[i] = await tab.eval<Seen>(`filmFrame(${t})`); drawn += performance.now() - a;
        const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 93 });
        writeFileSync(join(frames, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(data, "base64"));
      }
      if (tab.noise.length) console.log(tab.noise.slice(0, 5).join("\n"));
      await tab.close();
      console.log(`${park}: ${list.length} frames, ${secs()} s in, ${(drawn / list.length).toFixed(0)} of ${((performance.now() - from) / list.length).toFixed(0)} ms a frame drawing`);
    };
    await Promise.all(Array.from({ length: TABS }, async () => { for (let next = stretches.shift(); next; next = stretches.shift()) await shootPark(next.park, next.list); }));
  } finally { stop(); site.stop(); }
  writeFileSync(seenFile, JSON.stringify(seen));
  return seen;
}
function framesFrom(folder: string): Seen[] {
  const n = readdirSync(folder).filter((f) => /^\d{5}\.jpg$/.test(f)).length, seen = check(SeenList, JSON.parse(readFileSync(seenFile, "utf8")));
  if (n !== times.length || seen?.length !== n) throw new Error(`${folder} has ${n} frames and ${seen?.length ?? "no"} records, the film has ${times.length}`);
  mkdirSync(out, { recursive: true });
  return seen;
}
const seen = shot ? framesFrom(shot) : await shootFrames();
const fell = times.filter((_, i) => seen[i]!.bail);
if (fell.length) console.warn(`The rider is down at ${fell.map((t) => t.toFixed(2)).join(", ")} s`);
if (args.includes("--frames")) { console.log(`${times.length} frames in ${frames}`); process.exit(0); }
const pics = join(frames, "%05d.jpg");
if (some) {
  await Bun.$`ffmpeg -loglevel error -y -i ${pics} -vf ${`scale=340:-1,tile=3x${Math.ceil(some.length / 3)}`} -frames:v 1 -q:v 3 ${join(out, "sheet.jpg")}`;
  console.log(join(out, "sheet.jpg"));
} else {
  score(join(out, "score.wav"), seen);
  const file = join(out, "skate-tech-park-trailer.mp4");
  await Bun.$`ffmpeg -loglevel error -y -framerate ${T.fps} -i ${pics} -i ${join(out, "score.wav")} -c:v libx264 -preset veryfast -crf 19 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart ${file}`;
  console.log(file);
}
