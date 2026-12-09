// Tour page "Decks" (#7509, brief 8), on a phone in headless Chrome: the hero's two decks run at different tempos and
// nothing sounds until Play is tapped; Sync brings B to A's tempo and onto its beat, a hot cue jumps and stays on the
// beat, and the crossfader hands the room to B. The EQ stop starts with B's lows killed. Try it opens the mix lesson.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: each deck-mix figure makes and scans two 30 s tracks at 48 kHz, in headless Chrome on CI
useBrowser();

test.skipIf(!hasChrome)("Decks: sync two decks, hear them only after a tap, cue on the beat and cross over", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const at = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="deck-mix"]')`;
  const hero = at("hero");
  const read = (fig: string, name: string) => page<string>(`[...${fig}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  const bpm = async (deck: string) => Number.parseFloat(await read(hero, `Deck ${deck} `));
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=decks`, 0);
    await until("the page", "window.qtour?.state().page === 'decks'");
    await until("the hero decks", `${hero}?.dataset.figure === "on"`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    // the beat finder hears the two demo tracks at their own tempos
    expect(Math.abs((await bpm("A")) - 124)).toBeLessThan(0.3);
    expect(Math.abs((await bpm("B")) - 128)).toBeLessThan(0.3);

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the decks sounding", `${hero}.dataset.sound === "on"`);
    await page(`${hero}.querySelector("[data-sync]").click()`);
    expect(await bpm("B")).toBe(await bpm("A"));
    expect(Math.abs(Number(await page<string>(`${hero}.dataset.apart`)))).toBeLessThanOrEqual(25);
    expect(await read(hero, "Beats apart ")).toBe("in step");

    await page(`[...${hero}.querySelectorAll("[data-cue]")][1].click()`);
    expect(Math.abs(Number(await page<string>(`${hero}.dataset.apart`)))).toBeLessThanOrEqual(25);
    await page(`(() => { const s = [...${hero}.querySelectorAll('input[type="range"]')].find((i) => i.labels[0].textContent === "Crossfader"); s.value = "1"; s.dispatchEvent(new Event("input")); })()`);
    expect(await read(hero, "Room hears ")).toBe("A 0% · B 100%");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the decks stopped", `${hero}.dataset.sound === "off"`);

    await page(`(${at("eq")}.scrollIntoView({ block: "center" }), 0)`); // the figure itself: on a phone the stop's words push it below the fold
    await until("the EQ stop", `${at("eq")}?.dataset.figure === "on"`);
    expect(await read(at("eq"), "Lows ")).toBe("A 0 dB · B killed");
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/decks.html?lesson=mix");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
