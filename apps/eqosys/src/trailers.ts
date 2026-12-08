// Each app's clips: short reels of it being played, cut by scripts/trailers.ts at the repo root into public/trailers/, which
// writes trailers.json. A tile plays its app's first clip on hover; the app's page plays them all (app/trailers.client.ts).
// Ads (scripts/trailer-ads) are one file each in ./ads, so two ads in flight never touch the same file; they play after
// the app's own clips, in file-name order.
import { arr, check, num, obj, rec, str, type Of } from "@rustybuns/util/guard";
import list from "./trailers.json";

const Clip = obj({ file: str(120, { re: /^[a-z0-9-]+\.mp4$/ }), title: str(60, { min: 1 }), secs: num(0, 300) });
export type Clip = Of<typeof Clip>;
const Clips = rec(arr(Clip, 12), 100);
const AdClip = obj({ for: str(60, { re: /^[a-z0-9-]+$/ }), file: str(120, { re: /^ad-[a-z0-9-]+\.mp4$/ }), title: str(60, { min: 1 }), secs: num(0, 300) });

const ALL = check(Clips, list);
if (!ALL) throw new Error("trailers.json is not a list of clips");

// Vite gathers ./ads in the worker; bun test (no import.meta.glob) reads the folder.
const adFiles: Record<string, unknown> = typeof Bun === "undefined"
  ? import.meta.glob("./ads/*.json", { eager: true, import: "default" })
  : Object.fromEntries([...new Bun.Glob("ads/*.json").scanSync(import.meta.dir)].map((f) => [f, require(`${import.meta.dir}/${f}`)]));
const ADS = Object.entries(adFiles).sort(([a], [b]) => a.localeCompare(b)).map(([path, raw]) => {
  const ad = check(AdClip, raw);
  if (!ad) throw new Error(`${path} is not an ad clip`);
  return ad;
});

/** An app's clips in the order they play, with each one's address and still. */
export const clipsOf = (id: string) => [...(ALL[id] ?? []), ...ADS.filter((a) => a.for === id).map(({ file, title, secs }) => ({ file, title, secs }))]
  .map((c) => ({ ...c, src: `/trailers/${c.file}`, still: `/trailers/${c.file.replace(/\.mp4$/, ".jpg")}` }));
