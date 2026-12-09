// Tour page "What is a sound?" (#7509, brief 7), on a phone in headless Chrome: the hero's converter is silent until
// Play is tapped; dragging Sample rate down while it plays changes the numbers it keeps and the highest pitch it can
// hold; the "Back out" stop starts at 4,000 a second with only Smoothing on show. Then Try it goes into the lessons.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: one journey through a phone tab that plays the converter and redraws its sample figures in software on CI
useBrowser();

test.skipIf(!hasChrome)("What is a sound?: the riff plays only after a tap, and a lower sample rate keeps fewer numbers", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 150);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="sample-hear"]')`;
  const read = (fig: string, name: string) => `[...${fig}.querySelectorAll(".lf-read span")].find((s) => s.textContent.startsWith("${name}")).textContent`;
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=what-is-a-sound`, 0);
    await until("the page", "window.qtour?.state().page === 'what-is-a-sound'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others"))
      .toEqual(["hero", "air", "in-out", "ear", "numbers", "bits", "back-out", "who", "try"]);
    await until("the converter", `${hero}?.dataset.figure === "on"`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    expect(await page<string>(read(hero, "Highest pitch"))).toContain("24 kHz");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff sounding", `${hero}.dataset.sound === "on"`);
    await page(`(() => { const s = ${hero}.querySelector('input[type=range]'); s.value = "5"; s.dispatchEvent(new Event("input")); })()`);
    expect(await page<string>(`${hero}.dataset.rate`)).toBe("2000");
    expect(await page<string>(read(hero, "Highest pitch"))).toContain("1 kHz");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="back-out"]').scrollIntoView({ block: "center" }), 0)`);
    const back = `document.querySelector('[data-part="back-out"] [data-figure-id="sample-hear"]')`;
    await until("the Back out stop", `${back}?.dataset.figure === "on"`);
    expect(await page<string>(`${back}.dataset.rate`)).toBe("4000");
    expect(await page<number>(`${back}.querySelectorAll("input[type=range]").length`)).toBe(0);
    await page(`${back}.querySelector('[data-id="on"]').click()`);
    expect(await page<string>(`${back}.dataset.smooth`)).toBe("on");
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/learn.html?lesson=explore-sound");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
