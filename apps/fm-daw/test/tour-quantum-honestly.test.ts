// Tour page "Quantum, honestly." (#7509, brief 13), on a phone in headless Chrome: the hero's electron-at-a-wall is
// silent until Listen is tapped; a thicker wall makes the chance of getting through fall steeply, a thinner one brings
// it back; the tunnelling stop starts on a 0.8 nm wall; the breakdown stop is the avalanche figure; Try it opens the
// bands lesson, and the page never scrolls sideways.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("Quantum, honestly: hear tunnelling after a tap, and watch it fall away as the wall thickens", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const at = (part: string, id: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="${id}"]')`;
  const hero = at("hero", "tunnel-hear");
  const chance = async (fig: string) => Number((await page<string>(`${fig}.dataset.state`)).split(" ")[2]);
  const thickness = (fig: string, v: number) => page(`(() => { const s = [...${fig}.querySelectorAll('input[type="range"]')].find((i) => i.labels[0].textContent === "Barrier thickness"); s.value = "${v}"; s.dispatchEvent(new Event("input")); })()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=quantum-honestly`, 0);
    await until("the page", "window.qtour?.state().page === 'quantum-honestly'");
    await until("the hero figure", `${hero}?.dataset.figure === "on"`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    const thin = await chance(hero);
    expect(thin).toBeGreaterThan(0.05);

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the clicks sounding", `${hero}.dataset.sound === "on"`);
    // a wall 0.5 nm thicker: the chance falls by more than a hundredfold, not a little
    await thickness(hero, 0.8);
    expect(await chance(hero)).toBeLessThan(thin / 100);
    await thickness(hero, 0.3);
    expect(await chance(hero)).toBe(thin);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the clicks stopped", `${hero}.dataset.sound === "off"`);

    for (const [part, id] of [["bands", "level-splitting"], ["gaps", "band-diagram"], ["silicon", "toy-conduct"], ["tunnel", "tunnel-hear"], ["breakdown", "avalanche"]] as const) {
      await page(`(${at(part, id)}.scrollIntoView({ block: "center" }), 0)`); // the figure itself: on a phone the stop's words push it below the fold
      await until(`the ${part} stop`, `${at(part, id)}?.dataset.figure === "on"`);
    }
    expect((await page<string>(`${at("tunnel", "tunnel-hear")}.dataset.state`)).split(" ")[0]).toBe("0.80");
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/learn.html?lesson=bands");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
