// The titans' bench through the running page (?titan=<id>): each one stands up, goes through its phases and draws.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { launchChrome, load, openTab, startVite, type Chrome } from "./chrome-kit.ts";

let chrome: Chrome, vite: { url: string; stop: () => void };
beforeAll(async () => { [vite, chrome] = await Promise.all([startVite(resolve(import.meta.dir, "..")), launchChrome()]); }, 90_000);
afterAll(() => { chrome?.stop(); vite?.stop(); });

test("each titan can be called up from the page, rises and hunts, and its shaders compile", async () => {
  const tab = await openTab(chrome.cdp, { w: 480, h: 300 });
  await load(chrome.cdp, tab, `${vite.url}?titan=megalodon&quality=low`, 200);
  const T = "mythicMasters.titan.bench()";
  await tab.eval(`mythicMasters.titan.show("megalodon")`);
  // a finger reaches every button: the hud over the arena lets taps through unless told not to
  expect(await tab.eval<string[]>(`[...document.querySelectorAll(".titan-bench button")].filter((b) => {
    const r = b.getBoundingClientRect(); return !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((b) => b.textContent)`)).toEqual([]);
  for (const id of ["megalodon", "leviathan", "blue-ox"]) {
    const got = await tab.eval<{ low: number; high: number; id: string; phase: string }>(`(async () => {
      const t = ${T}, click = (k, v) => document.querySelector("[data-" + k + "=" + v + "]").click(), run = (s) => { for (let i = 0; i < s * 30; i++) t.step(1 / 30); return t.state().mouth[1]; };
      t.hold(true); click("titan", "${id}"); click("phase", "omen"); const low = run(12); click("phase", "rise"); let high = -99; for (let i = 0; i < 24; i++) high = Math.max(high, run(0.5)); click("phase", "hunt"); run(1);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { low, high, id: t.state().id, phase: t.state().phase };
    })()`);
    expect(got).toMatchObject({ id, phase: "hunt" });
    expect(got.high - got.low).toBeGreaterThan(20); // it came up out of the sea, or stood up
  }
  expect(tab.noise.filter((n) => /shader|WebGL|titan/i.test(n))).toEqual([]);
  await tab.close();
}, 120_000); // slow: CI's software GL compiles three titans' shaders
