// The phone shelf slide (#7960, #8021), through the running page in headless Chrome (scripts/chrome.ts): at 390x844 the store
// opens at the fullest aisle's left shelf, ‹ › come back beside Look around, › steps along the left shelf and on to the right one,
// each arrow greys at the strip's ends, and taps across the screen at each stop turn over every tape in that aisle, the end ones
// too. At 1280x720 a shelf fits the screen, so the bar is Look around alone. Reduced motion, so the camera snaps to each stop and
// a tap turns its tape at once.
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { chromePath, chromeStartMs, launchChrome, load, openTab, until, type Tab } from "../../../scripts/chrome.ts";

setDefaultTimeout(30_000);
const hasChrome = !!chromePath();
const app = join(import.meta.dir, "..");
let chrome: Awaited<ReturnType<typeof launchChrome>>;
let server: ReturnType<typeof Bun.serve> | undefined;
const tabs: Tab[] = [];

beforeAll(async () => {
  if (!hasChrome) return;
  // What wrangler's build step makes (wrangler.jsonc): menu.ts and store.ts bundled next to the static page.
  const built = await Bun.build({ entrypoints: [join(app, "menu.ts"), join(app, "store.ts")], target: "browser", format: "esm" });
  if (!built.success) throw new Error(built.logs.join("\n"));
  const js = new Map(await Promise.all(built.outputs.map(async (o) => [`/${o.path.split("/").pop()}`, await o.text()] as const)));
  server = Bun.serve({
    port: 0,
    fetch: async (req) => {
      const path = new URL(req.url).pathname;
      const code = js.get(path);
      if (code) return new Response(code, { headers: { "content-type": "text/javascript" } });
      const file = Bun.file(join(app, "public", path === "/" ? "index.html" : path));
      return (await file.exists()) ? new Response(file) : new Response("", { status: 404 });
    },
  });
  chrome = await launchChrome();
}, chromeStartMs + 30_000);
afterEach(async () => { await Promise.all(tabs.splice(0).map((t) => t.close())); });
afterAll(() => { chrome?.stop(); void server?.stop(true); });

interface Button { shown: boolean; disabled: boolean }
interface Bar { here: string; slide: boolean; left: Button; right: Button }
const BAR = `(() => {
  const btn = (id) => { const b = document.getElementById(id); return { shown: getComputedStyle(b).display !== "none", disabled: b.disabled }; };
  return { here: document.getElementById("walk-here").textContent, slide: document.querySelector(".walk-ui").hasAttribute("data-slide"), left: btn("walk-left"), right: btn("walk-right") };
})()`;

/** The store at this size, stocked and standing at its first shelf. Every tape a tap turns over is noted in `__turned`, and its
 *  card is shut again at once, so the next tap reaches the shelf. */
async function store(w: number, h: number) {
  const tab = await openTab(chrome.cdp, { w, h }, true);
  tabs.push(tab);
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await tab.call("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__turned = []; addEventListener("store:turn", (e) => { window.__turned.push(e.detail); queueMicrotask(() => document.getElementById("boxback").close()); });`,
  });
  await load(chrome.cdp, tab, `http://127.0.0.1:${server!.port}/`, 0);
  await until(tab, `document.querySelector(".walk-ui")?.getAttribute("data-at") === "shelf"`, "the store stocked and standing at a shelf", 20_000);
  return tab;
}

/** The tapes a tap anywhere on the shelves turns over (a touch down and up every 40 px: a tape is about 90 px wide and 140 tall
 *  at this size), clear of the top corner's
 *  Classic site and the bar at the bottom. The touches go in order in one burst. */
async function tapAcross(tab: Tab, w: number, h: number) {
  await tab.eval("(window.__turned = [], 1)");
  const taps: Promise<unknown>[] = [];
  for (let y = 80; y < h - 150; y += 40)
    for (let x = 10; x < w; x += 40)
      taps.push(
        tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }),
        tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
      );
  await Promise.all(taps);
  return tab.eval<string[]>("window.__turned");
}

test.skipIf(!hasChrome)("on a phone, ‹ › slide along both shelves of the aisle, end to end, and every tape on them can be tapped", async () => {
  const W = 390, H = 844;
  const tab = await store(W, H);
  // The aisle you arrive in: the fullest section, its apps on its two shelves.
  const aisle = await tab.eval<{ sign: string; apps: string[] }>(`(() => { const s = window.__stock.reduce((a, b) => (b.apps.length > a.apps.length ? b : a)); return { sign: s.sign.filter(Boolean).join(" "), apps: s.apps.map((a) => a.name) }; })()`);
  const leftShelf = `${aisle.sign}, left shelf`, rightShelf = `${aisle.sign}, right shelf`;
  const first = await tab.eval<Bar>(BAR);
  expect(first.here).toBe(leftShelf);
  expect(first.slide).toBe(true);
  expect(first.left).toEqual({ shown: true, disabled: true });
  expect(first.right).toEqual({ shown: true, disabled: false });

  // › to the strip's end, tapping across the screen at every stop on the way.
  const walk = [first.here];
  const turned = new Set(await tapAcross(tab, W, H));
  for (let stop = 0; stop < 12 && !(await tab.eval<Bar>(BAR)).right.disabled; stop++) {
    await tab.eval(`(document.getElementById("walk-right").click(), 1)`);
    // Two frames, so the camera stands at the stop the bar now names.
    await tab.eval("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))");
    walk.push((await tab.eval<Bar>(BAR)).here);
    for (const t of await tapAcross(tab, W, H)) turned.add(t);
  }
  const last = await tab.eval<Bar>(BAR);
  expect(last.here).toBe(rightShelf);
  expect(last.slide).toBe(true);
  expect(last.right).toEqual({ shown: true, disabled: true });
  expect(last.left).toEqual({ shown: true, disabled: false });
  // More than one stop a shelf, the left shelf's then the right's, never back.
  const turn = walk.indexOf(rightShelf);
  expect(turn).toBeGreaterThan(1);
  expect(walk.length - turn).toBeGreaterThan(1);
  expect(walk.slice(0, turn).every((h) => h === leftShelf) && walk.slice(turn).every((h) => h === rightShelf)).toBe(true);

  expect(aisle.apps.filter((a) => !turned.has(a))).toEqual([]);
  expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
});

test.skipIf(!hasChrome)("on a wide screen a shelf fits, so the bar at it is Look around alone", async () => {
  const tab = await store(1280, 720);
  const bar = await tab.eval<Bar>(BAR);
  expect(bar.slide).toBe(false);
  expect(bar.left.shown).toBe(false);
  expect(bar.right.shown).toBe(false);
});

// Every size `bun run sizes` checks: the walk bar's buttons are all on screen, clear of the Cmd+K chip, big enough for a finger on
// a touch screen, and the store picked the tier quality.ts gives this device (a CI runner with 4 cores gets mid on a laptop screen).
test.skipIf(!hasChrome)("at every screen size the walk buttons are on screen, finger-sized on touch, and the tier fits the device", async () => {
  const { SIZES } = await import("../scripts/sizes.ts");
  const { pick } = await import("../quality.ts");
  const ON = `(() => {
    const box = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, h: b.height }; };
    const shown = [...document.querySelectorAll(".walk-ui button")].filter((b) => getComputedStyle(b).display !== "none").map(box);
    const chip = [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).position === "fixed" && e.getBoundingClientRect().width < 200 && e.getBoundingClientRect().right > innerWidth - 120 && e.getBoundingClientRect().bottom > innerHeight - 120).map(box);
    return { w: innerWidth, h: innerHeight, shown, chip, tier: document.getElementById("walkin").dataset.quality, coarse: matchMedia("(pointer: coarse)").matches, short: Math.min(screen.width, screen.height), cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory };
  })()`;
  type Box = { x: number; y: number; r: number; b: number; h: number };
  for (const [name, w, h] of SIZES) {
    const touch = w < 1000;
    const tab = await openTab(chrome.cdp, { w, h }, touch);
    tabs.push(tab);
    await load(chrome.cdp, tab, `http://127.0.0.1:${server!.port}/`, 0);
    for (const at of ["shelf", "walkway"]) {
      if (at === "walkway") await tab.eval(`(document.getElementById("walk-in").click(), 1)`);
      await until(tab, `document.querySelector(".walk-ui")?.getAttribute("data-at") === "${at}"`, `${name}: at the ${at}`, 20_000);
      const s = await tab.eval<{ w: number; h: number; shown: Box[]; chip: Box[]; tier: string; coarse: boolean; short: number; cores?: number; memory?: number }>(ON);
      expect(s.shown.length, `${name} ${at}`).toBeGreaterThan(0);
      for (const b of s.shown) {
        expect(b.x >= 0 && b.y >= 0 && b.r <= s.w && b.b <= s.h, `${name} ${at}: a button off screen`).toBe(true);
        if (touch) expect(b.h, `${name} ${at}: button height`).toBeGreaterThanOrEqual(44);
        for (const c of s.chip) expect(b.r <= c.x || b.x >= c.r || b.b <= c.y || b.y >= c.b, `${name} ${at}: under the Cmd+K chip`).toBe(true);
      }
      expect(s.tier, name).toBe(pick(s).tier);
      // A phone-size touch screen is low whatever the machine.
      if (touch && Math.min(w, h) < 600) expect(s.tier, name).toBe("low");
    }
    await tab.close();
  }
}, 240_000); // slow: nine page loads in headless Chrome, 37 s on a CI runner

// The owner's ask (the first aisle holds every app, the ones they care about most first): at a phone and a laptop the store
// opens in Staff Picks, stocked from picks.json in that order, and the classic wall stacks the same boxes in rows.
test.skipIf(!hasChrome)("the first aisle is every app in the owner's order, and it is the one you walk into, at phone and laptop sizes", async () => {
  const picks: string[] = await Bun.file(join(app, "public/picks.json")).json();
  for (const [w, h] of [[390, 844], [1280, 720]] as const) {
    const tab = await store(w, h);
    const first = await tab.eval<{ sign: string; apps: string[] }>(`({ sign: window.__stock[0].sign.join(" "), apps: window.__stock[0].apps.map((a) => a.app) })`);
    expect(first.sign, `${w}`).toBe("Staff Picks");
    expect(first.apps, `${w}`).toEqual(picks);
    expect((await tab.eval<Bar>(BAR)).here, `${w}`).toBe("Staff Picks, left shelf");

    const classic = await openTab(chrome.cdp, { w, h }, w < 1000);
    tabs.push(classic);
    await load(chrome.cdp, classic, `http://127.0.0.1:${server!.port}/?classic`, 0);
    await until(classic, `document.querySelectorAll("#gateway-shelf .case[aria-label]").length > 0`, "the classic wall stocked", 20_000);
    const wall = await classic.eval<{ names: string[]; rows: number }>(`(() => {
      const boxes = [...document.querySelectorAll("#gateway-shelf .slot:not(.bare-shelf)")];
      return { names: boxes.map((s) => s.querySelector(".case").ariaLabel.replace(/: turn the box over$/, "")), rows: new Set(boxes.map((s) => Math.round(s.getBoundingClientRect().top))).size };
    })()`);
    const names = await classic.eval<Record<string, string>>(`fetch("apps.json").then((r) => r.json()).then((l) => Object.fromEntries(l.map((a) => [a.app, a.name])))`);
    expect(wall.names, `${w}`).toEqual(picks.map((id) => names[id]));
    expect(wall.rows, `${w}: stacked in rows`).toBeGreaterThan(3);
  }
});

// A tap on bare shelf stops at the unit: it never turns over a tape round its back, in the next aisle (#8031). The Games aisle,
// at a phone: every tape a tap anywhere on its left shelf turns over is one of its own.
test.skipIf(!hasChrome)("on a phone, a tap on a shelf only turns over that aisle's own tapes, never one round the back of the unit", async () => {
  const W = 390, H = 844;
  const tab = await store(W, H);
  const games = await tab.eval<string[]>(`window.__stock.find((s) => s.sign.join(" ").trim() === "Games").apps.map((a) => a.name)`);
  await tab.eval(`(document.getElementById("walk-in").click(), 1)`);
  await until(tab, `document.querySelector(".walk-ui")?.getAttribute("data-at") === "walkway"`, "out on the walkway", 20_000);
  for (let i = 0; i < 8 && (await tab.eval<Bar>(BAR)).here !== "Games"; i++) await tab.eval(`(document.getElementById("walk-right").click(), 1)`);
  expect((await tab.eval<Bar>(BAR)).here).toBe("Games");
  await tab.eval(`(document.getElementById("walk-here").click(), 1)`);
  await until(tab, `document.getElementById("walk-here").textContent === "Games, left shelf"`, "at the Games left shelf", 20_000);
  await tab.eval("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))");
  const turned = await tapAcross(tab, W, H);
  expect(turned.length).toBeGreaterThan(0);
  expect(turned.filter((t) => !games.includes(t))).toEqual([]);
});
