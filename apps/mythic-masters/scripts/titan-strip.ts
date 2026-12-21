// Films a titan's move and lays the frames out side by side: `bun scripts/titan-strip.ts <out.jpg> <id> <phase> <view>
// [--from s] [--every s] [--n 12] [--cols 4] [--near k] [--round rad] [--lift k] [--turn w] [--speed v] [--jaw 0..1] [--size WxH]`.
// More strips after a `+`, all filmed by one Chrome. The bench's clock is stepped by hand, so a strip is the same every
// time however slow the machine. `MM_URL` uses a dev server already up.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { launchChrome, load, openTab, startVite, type Tab } from "../../../scripts/chrome.ts";

const read = (args: string[]) => {
  const { values: o, positionals: [out = "", id = "megalodon", phase = "hunt", view = "side"] } = parseArgs({ args, allowPositionals: true, options: {
    from: { type: "string", default: "6" }, every: { type: "string", default: "0.4" }, n: { type: "string", default: "12" }, cols: { type: "string", default: "4" }, near: { type: "string", default: "1" }, round: { type: "string", default: "0" }, lift: { type: "string", default: "0" },
    turn: { type: "string", default: "0" }, speed: { type: "string" }, jaw: { type: "string" }, size: { type: "string", default: "480x300" },
  } });
  return { ...o, out, id, phase, view };
};
const jobs = process.argv.slice(2).reduce<string[][]>((a, x) => { if (x === "+") a.push([]); else a.at(-1)!.push(x); return a; }, [[]]).map(read);
if (jobs.some((j) => !j.out)) { console.error("usage: bun scripts/titan-strip.ts <out.jpg> <id> <phase> <view> [--from s --every s --n 12] [+ <out.jpg> ...]"); process.exit(2); }
const vite = process.env.MM_URL ? { url: process.env.MM_URL, stop() {} } : await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
const T = "mythicMasters.titan.bench()";

async function film(tab: Tab, o: (typeof jobs)[number]) {
  const [w = 480, h = 300] = o.size.split("x").map(Number), n = Number(o.n), cols = Math.min(Number(o.cols), n), file = resolve(o.out), skip = Number(o.from), every = Number(o.every);
  mkdirSync(dirname(file), { recursive: true });
  await tab.call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await tab.eval(`(() => { const t = ${T}; document.querySelector("#hud").hidden = true; t.hold(true); t.show(${JSON.stringify(o.id)}, ${JSON.stringify(o.phase)}, true); t.look(${JSON.stringify(o.view)}, ${Number(o.near)}, ${Number(o.round)}, ${Number(o.lift)});
    t.drive(${o.speed ? Number(o.speed) : "t.state().speed"}, ${Number(o.turn)}); t.bite(${o.jaw ? Number(o.jaw) : null});
    for (let s = 0; s < ${skip}; s += 1 / 30) t.step(1 / 30); })()`);
  const shots: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i) await tab.eval(`(() => { for (let s = 0; s < ${every} - 1e-6; s += 1 / 30) ${T}.step(1 / 30); })()`);
    await tab.eval("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
    shots.push((await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 88 })).data);
  }
  // laid out by the browser itself: no image library needed
  const sheet = n === 1 ? shots[0]! : await tab.eval<string>(`(async () => { const c = document.createElement("canvas"); c.width = ${w * cols}; c.height = ${h * Math.ceil(n / cols)}; const x = c.getContext("2d"); let i = 0;
    for (const s of ${JSON.stringify(shots)}) { const m = new Image(); m.src = "data:image/jpeg;base64," + s; await m.decode(); const X = (i % ${cols}) * ${w}, Y = Math.floor(i / ${cols}) * ${h}; x.drawImage(m, X, Y); x.fillStyle = "#fff"; x.font = "16px sans-serif"; x.fillText((${skip} + i * ${every}).toFixed(1) + " s", X + 8, Y + 20); i++; }
    return c.toDataURL("image/jpeg", 0.86).split(",")[1]; })()`);
  writeFileSync(file, Buffer.from(sheet, "base64"));
  console.log(file, JSON.stringify(await tab.eval(`${T}.state()`)));
}

try {
  const tab = await openTab(cdp, { w: 480, h: 300 });
  await load(cdp, tab, `${vite.url}?titan=${jobs[0]!.id}&quality=high`, 200);
  for (let i = 0; i < 200 && !(await tab.eval<boolean>(`!!globalThis.mythicMasters?.titan.bench()`)); i++) await Bun.sleep(100);
  await tab.eval(`document.head.insertAdjacentHTML("beforeend", "<style>body > :not(canvas) { visibility: hidden !important }</style>")`);
  for (const job of jobs) await film(tab, job);
  if (tab.noise.length) console.log(tab.noise.slice(0, 6).join("\n").slice(0, 3000));
  await tab.close();
} finally { stop(); vite.stop(); }
