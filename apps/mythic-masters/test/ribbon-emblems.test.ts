// The closed chapter ribbons on a phone, through the running app (#6117 round 120): each carries its own emblem, sewn
// in satin stitch (src/stitch.ts) in two threads, gold and a pale cream (the beast's horn, the chart's middle fold,
// half the shield), where a drawn icon was one gold; and the ribbons stay inside a 390 px wide screen.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // vite serves the game cold, then the world loads in headless Chrome

type Box = { tab: string; x: number; y: number; w: number; h: number };

test.skipIf(!chromePath())("on a phone each closed ribbon shows its own sewn emblem, and nothing overflows at 390 wide", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.journey.journal(true)");
    await waitFor(tab, "the journal's ribbons", "document.querySelectorAll('#journalTabs .ribbon:not(.on) .ri').length === 7");
    // the book swings open (page.ts swing): until it lies flat the ribbons are on a sheet turned edge-on, off the
    // screen; a fixed wait ran out before it did on a loaded runner
    await waitFor(tab, "the book to lie open", "[...document.querySelectorAll('#journal .paper')].every((p) => p.getAnimations().every((a) => a.playState === 'finished'))",
      30_000, "[...document.querySelectorAll('#journalTabs .ribbon')].map((b) => { const o = b.getBoundingClientRect(); return [b.dataset.tab, Math.round(o.left), Math.round(o.right)]; })");

    const boxes = await tab.eval<Box[]>(`[...document.querySelectorAll('#journalTabs .ribbon:not(.on)')].filter((b) => b.offsetWidth).map((b) => {
      const r = b.querySelector('.ri').getBoundingClientRect(), o = b.getBoundingClientRect();
      if (o.left < 0 || o.right > innerWidth) return null;
      return { tab: b.dataset.tab, x: r.left, y: r.top, w: r.width, h: r.height };
    })`);
    expect(await tab.eval<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(390);
    expect(boxes.map((b) => b?.tab).sort()).toEqual(["bestiary", "binding", "factions", "guides", "lineup", "regions"]);

    // each emblem as it is on screen, four times over: how much of it is pale thread, and a coarse picture of it. One
    // screenshot round all the ribbons, cut up in the page: a shot per ribbon took this test to 150 s of 180 on CI.
    for (const b of boxes) expect(b.w).toBeGreaterThanOrEqual(24);
    const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
    const all = { x: x0, y: y0, width: Math.max(...boxes.map((b) => b.x + b.w)) - x0, height: Math.max(...boxes.map((b) => b.y + b.h)) - y0, scale: 4 };
    const { data } = await tab.call("Page.captureScreenshot", { format: "png", clip: all });
    // in CSS pixels: the shot comes back at the clip's scale times the phone's pixel ratio, so the page scales the cuts
    const cuts = JSON.stringify(boxes.map((b) => [b.x - x0, b.y - y0, b.w, b.h]));
    const looks = await tab.eval<{ pale: number; picture: number[] }[]>(`new Promise((ok) => { const img = new Image(); img.onload = () => {
      const k = img.width / ${all.width};
      ok(${cuts}.map(([x, y, w, h]) => { const sx = x * k, sy = y * k, sw = w * k, sh = h * k;
        const c = document.createElement('canvas'); c.width = Math.round(sw); c.height = Math.round(sh); const g = c.getContext('2d'); g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const px = g.getImageData(0, 0, c.width, c.height).data, luma = (i) => 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
        let pale = 0; const picture = new Array(16).fill(0);
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4;
          if (Math.min(px[i], px[i + 1], px[i + 2]) > 185) pale++;
          if (luma(i) > 140) picture[Math.floor(y * 4 / c.height) * 4 + Math.floor(x * 4 / c.width)]++; }
        return { pale: pale / (c.width * c.height), picture: picture.map((v) => v / (c.width * c.height / 16)) };
      }));
    }; img.src = 'data:image/png;base64,${data}'; })`);
    for (const l of looks) expect(l.pale).toBeGreaterThan(0.004);
    // no two ribbons carry the same emblem
    for (let i = 0; i < looks.length; i++) for (let j = i + 1; j < looks.length; j++) {
      const diff = looks[i]!.picture.reduce((s, v, k) => s + Math.abs(v - looks[j]!.picture[k]!), 0);
      expect(diff).toBeGreaterThan(0.5);
    }
  } finally {
    chrome.stop(); vite.stop();
  }
});
