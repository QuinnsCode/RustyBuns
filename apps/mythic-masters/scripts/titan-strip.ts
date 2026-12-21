// Films a titan's move and lays the frames out side by side: `bun scripts/titan-strip.ts <out.jpg> <id> <phase> <view>
// [--from s] [--every s] [--n 12] [--cols 4] [--near k] [--round rad] [--lift k] [--turn w] [--speed v] [--jaw 0..1] [--size WxH]`. The bench's
// clock is stepped by hand, so a strip is the same every time however slow the machine. `--url` uses a dev server
// already up. Each frame is also written beside the strip as <out>-<nn>.jpg with --frames.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

const { values: o, positionals: [out, id = "megalodon", phase = "hunt", view = "side"] } = parseArgs({ allowPositionals: true, options: {
  from: { type: "string", default: "6" }, every: { type: "string", default: "0.4" }, n: { type: "string", default: "12" }, cols: { type: "string", default: "4" }, near: { type: "string", default: "1" }, round: { type: "string", default: "0" }, lift: { type: "string", default: "0" },
  turn: { type: "string", default: "0" }, speed: { type: "string" }, jaw: { type: "string" }, size: { type: "string", default: "640x400" }, url: { type: "string" }, frames: { type: "boolean", default: false },
} });
if (!out) { console.error("usage: bun scripts/titan-strip.ts <out.jpg> <id> <phase> <view> [--from s --every s --n 12]"); process.exit(2); }
const [w = 640, h = 400] = o.size.split("x").map(Number), n = Number(o.n), cols = Math.min(Number(o.cols), n), file = resolve(out);
mkdirSync(dirname(file), { recursive: true });
const vite = o.url ? { url: o.url, stop() {} } : await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, { w, h });
  await load(cdp, tab, `${vite.url}?titan=${id}&quality=high`, 500);
  const T = "mythicMasters.titan.bench()", skip = Number(o.from), every = Number(o.every);
  for (let i = 0; i < 200 && !(await tab.eval<boolean>(`!!globalThis.mythicMasters?.titan.bench()`)); i++) await Bun.sleep(100);
  await tab.eval(`(() => { const t = ${T}; document.querySelector("#hud").hidden = true; t.hold(true); t.show(${JSON.stringify(id)}, ${JSON.stringify(phase)}); t.look(${JSON.stringify(view)}, ${Number(o.near)}, ${Number(o.round)}, ${Number(o.lift)});
    ${o.speed || Number(o.turn) ? `t.drive(${o.speed ? Number(o.speed) : "t.state().speed"}, ${Number(o.turn)});` : ""} ${o.jaw ? `t.bite(${Number(o.jaw)});` : ""}
    for (let s = 0; s < ${skip}; s += 1 / 30) t.step(1 / 30); })()`);
  const shots: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i) await tab.eval(`(() => { for (let s = 0; s < ${every} - 1e-6; s += 1 / 30) ${T}.step(1 / 30); })()`);
    await tab.eval("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
    const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    shots.push(shot.data);
    if (o.frames) writeFileSync(file.replace(/\.jpg$/, `-${String(i + 1).padStart(2, "0")}.jpg`), Buffer.from(shot.data, "base64"));
  }
  // laid out by the browser itself: no image library needed
  const sheet = n === 1 ? shots[0]! : await tab.eval<string>(`(async () => { const c = document.createElement("canvas"); c.width = ${w * cols}; c.height = ${h * Math.ceil(n / cols)}; const x = c.getContext("2d"); let i = 0;
    for (const s of ${JSON.stringify(shots)}) { const m = new Image(); m.src = "data:image/jpeg;base64," + s; await m.decode(); const X = (i % ${cols}) * ${w}, Y = Math.floor(i / ${cols}) * ${h}; x.drawImage(m, X, Y); x.fillStyle = "#fff"; x.font = "16px sans-serif"; x.fillText((${skip} + i * ${every}).toFixed(1) + " s", X + 8, Y + 20); i++; }
    return c.toDataURL("image/jpeg", 0.86).split(",")[1]; })()`);
  writeFileSync(file, Buffer.from(sheet, "base64"));
  console.log(file, JSON.stringify(await tab.eval(`${T}.state()`)));
  if (tab.noise.length) console.log(tab.noise.slice(0, 6).join("\n").slice(0, 3000));
  await tab.close();
} finally { stop(); vite.stop(); }
