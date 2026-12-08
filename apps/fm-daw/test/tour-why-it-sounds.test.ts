// Tour page "Why it sounds like that" (#7509, brief 3), on a phone in headless Chrome: the hero bakes the riff through
// Q Brit 3 on its own, silent until Play is tapped; a turn of Gain bakes again and the overtones climb; the Master stop
// starts at Gain 3 with only Master and Gain on show. Then Try it goes into Q Amp.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(90_000); // slow: each bake is the whole amp, sample by sample, in a worker on CI
useBrowser();

test.skipIf(!hasChrome)("Why it sounds like that: the real amp bakes, sounds only after a tap, and a knob turn re-bakes it", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 40_000, undefined, 150);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="amp-hear"]')`;
  const overtones = `Number([...${hero}.querySelectorAll(".lf-read span")].find((s) => s.textContent.startsWith("Overtones")).textContent.match(/(\\d+) %/)[1])`;
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=why-it-sounds`, 0);
    await until("the page", "window.qtour?.state().page === 'why-it-sounds'");
    // "others" (More of the Tour) shows only once there is a second page
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others"))
      .toEqual(["hero", "soft-hard", "warm", "tone-curve", "tone-hear", "output", "master", "who", "try"]);
    await until("the first bake", `${hero}?.dataset.baked === "ready"`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    const clean = await page<number>(overtones);

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the amp sounding", `${hero}.dataset.sound === "on"`);
    await page(`(() => { const s = ${hero}.querySelector('input[type=range]'); s.value = "10"; s.dispatchEvent(new Event("input")); })()`);
    await until("the bake at Gain 10", `${hero}.dataset.baked === "baking"`);
    await until("the bake at Gain 10 landing", `${hero}.dataset.baked === "ready"`);
    expect(await page<number>(overtones)).toBeGreaterThan(clean);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the amp stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="master"]').scrollIntoView({ block: "center" }), 0)`);
    const master = `document.querySelector('[data-part="master"] [data-figure-id="amp-hear"]')`;
    await until("the Master stop", `${master}?.dataset.figure === "on"`);
    expect(await page<string[]>(`[...${master}.querySelectorAll(".lf-row label")].map((l) => l.textContent + ":" + l.parentElement.querySelector("input").value)`)).toEqual(["Master:5", "Gain:3"]);
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/amp.html");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
