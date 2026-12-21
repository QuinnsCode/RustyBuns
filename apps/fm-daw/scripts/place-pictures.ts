// The Green Room's place pictures (public/places/<id>.jpg): each studio from the jam room's first-person view and each
// tool's own page, shot by `bun run probe` with the controls hidden, then shrunk to a small JPEG (sips) so the Green
// Room loads fast. Rerun after a studio or a tool changes how it looks:
//   bun apps/fm-daw/scripts/place-pictures.ts --url http://localhost:5173   (a dev server already running)
//   ... --only tool-amps,barn   (just those)
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const url = process.argv[process.argv.indexOf("--url") + 1] ?? "";
if (!url.startsWith("http")) throw new Error("give --url <the dev server>");
const OUT = join(import.meta.dir, "../public/places"), TMP = join(OUT, ".raw");
const STUDIOS = ["desert-gathering", "live-room", "mixing-room", "scoring-hall", "basement", "stone-room", "barn", "desk-concert", "orchestra-room", "console-room", "sound-stage"];
/** Hide everything but the 3D canvas (and what holds it). */
const BARE = "for (const el of document.querySelectorAll('body *')) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden';";
/** Hide whatever covers the whole page (a first-visit card and its dark backdrop). */
const UNCOVER = "for (const d of document.querySelectorAll('dialog[open]')) d.close(); for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (getComputedStyle(el).position === 'fixed' && r.width > innerWidth * 0.9 && r.height > innerHeight * 0.9) el.style.display = 'none'; }";
/** The 3D view alone, filling the page. */
const FILL = "const c = document.querySelector('canvas'); if (c) { c.parentElement.style.cssText = 'position:fixed;inset:0;z-index:9999;width:100vw;height:100vh'; dispatchEvent(new Event('resize')); }";
const wait = (ms: number) => `await new Promise((r) => setTimeout(r, ${ms}));`;
/** A field, a stage with two stacks, and a model of your own on it: a ring 7 m across, made here as an STL (mm, Z up). */
const OWN_MODEL = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), canvas = document.querySelector("canvas");
  const press = async (sel) => { for (let i = 0; i < 60 && !document.querySelector(sel); i++) await wait(100); document.querySelector(sel).click(); await wait(250); };
  const floor = async (x, z) => { const [clientX, clientY] = qstage.screen(x, z), at = { clientX, clientY, bubbles: true, pointerId: 1, isPrimary: true, button: 0 };
    for (const t of ["pointermove", "pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(t, at)); canvas.dispatchEvent(new MouseEvent("click", at)); await wait(300); };
  await press("#stage-plus"); await press('#sb-menu [data-act="new"]');
  for (const sel of ['[data-outdoor="1"]', '[data-arena="1"]', '[data-act="next"]', '[data-stage="2"]', '[data-act="next"]', '[data-box="horn-sub-21"]', '[data-box="stack-mid-bass"]', '[data-box="stack-mid-high"]', '[data-act="place"]']) await press("#sb-dialog " + sel);
  await floor(0, -16); await floor(-8, -11); await floor(8, -11); await press('.sb-place [data-act="done"]');
  const N = 48, M = 12, tris = [], p = (i, j) => { const a = i / N * Math.PI * 2, b = j / M * Math.PI * 2, r = 3000 + 450 * Math.cos(b); return [r * Math.cos(a), 450 * Math.sin(b), 3450 + r * Math.sin(a)]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) tris.push([p(i, j), p(i + 1, j), p(i + 1, j + 1)], [p(i, j), p(i + 1, j + 1), p(i, j + 1)]);
  const stl = new DataView(new ArrayBuffer(84 + tris.length * 50)); stl.setUint32(80, tris.length, true);
  tris.forEach((t, i) => t.flat().forEach((v, k) => stl.setFloat32(84 + i * 50 + 12 + k * 4, v, true)));
  await qstage.bringIn("ring.stl", stl.buffer); await floor(0, -16); await press('.sb-place [data-act="done"]');
  for (let i = 0; i < 6; i++) { const [clientX, clientY] = qstage.screen(0, -15); canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -220, clientX, clientY, bubbles: true, cancelable: true })); await wait(150); }
  await wait(1200);
`;
const SHOTS: { id: string; path: string; js: string }[] = [
  ...STUDIOS.map((s) => ({ id: s, path: `/jam.html?room=place-${s}&studio=${s}`, js: `await qjam.start(); if (qjam.state().you.cam !== 'first') qjam.cam(); ${wait(3000)} ${BARE} ${wait(400)} 1` })),
  { id: "tool-amps", path: "/amp.html", js: `await qamp.stage(true); ${wait(3000)} ${BARE} ${wait(400)} 1` },
  { id: "tool-decks", path: "/decks.html", js: `await qdecks.start(); ${wait(2000)} 1` },
  { id: "tool-speakers", path: "/speakers.html", js: `qspeakers.explode(0.35); ${wait(2000)} ${FILL} ${wait(1500)} 1` },
  { id: "tool-builder", path: "/builder.html", js: `${wait(4000)} ${UNCOVER} ${wait(400)} 1` },
  { id: "tool-eurorack", path: "/eurorack.html", js: `${wait(2500)} ${UNCOVER} ${wait(400)} 1` },
  { id: "tool-gear", path: "/studio.html", js: `await qstudio.start(); ${wait(3000)} ${BARE} ${wait(400)} 1` },
  { id: "tool-stage", path: "/rooms.html", js: `${wait(3000)} ${OWN_MODEL} 1` },
  { id: "tool-planner", path: "/rooms.html", js: `${wait(5000)} 1` },
  // the desk's first-visit card waits for a click (audio needs one): put it away for the picture
  { id: "tool-daw", path: "/desk", js: `${wait(2500)} ${UNCOVER} ${wait(500)} 1` },
];

const only = process.argv.includes("--only") ? (process.argv[process.argv.indexOf("--only") + 1] ?? "").split(",") : null;
await mkdir(TMP, { recursive: true });
for (const s of SHOTS.filter((x) => !only || only.includes(x.id))) {
  const raw = join(TMP, `${s.id}.png`), out = join(OUT, `${s.id}.jpg`);
  const shot = Bun.spawnSync(["bun", "run", "probe", "fm-daw", s.path, "--url", url, "--size", "960x600", "--settle", "6000", "--js", s.js, "--shot", raw], { cwd: join(import.meta.dir, "../../.."), stdout: "pipe", stderr: "pipe" });
  if (shot.exitCode !== 0) { console.error(`${s.id}: the shot failed\n${shot.stderr.toString().slice(-400)}`); continue; }
  // 360 px wide, quality 55: about 15 KB each
  const small = Bun.spawnSync(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "55", "--resampleWidth", "360", raw, "--out", out], { stdout: "pipe", stderr: "pipe" });
  console.log(small.exitCode === 0 ? `${s.id}: ${(Bun.file(out).size / 1024).toFixed(1)} KB` : `${s.id}: sips failed`);
}
await rm(TMP, { recursive: true, force: true });
