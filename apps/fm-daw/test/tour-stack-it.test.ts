// Tour page "Stack it" (#7509, brief 5), on a phone in headless Chrome: the hero's stack is two 4x12s in parallel on the
// tube head's 4 Ω tap, nothing sounds until Play is tapped, a third box matches no tap and goes quiet, walking back down
// the hall drops the level and delays the sound, and the last stop is the rack amp's wall of four. Try it opens the planner.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: two three.js stages with an avatar drawn in software on CI
useBrowser();

test.skipIf(!hasChrome)("Stack it: wire a stack, hear it only after a tap, walk back and it drops", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="stack-stage"]')`;
  const read = (name: string) => page<string>(`[...${hero}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  const seg = (label: string, words: string) => page(`[...${hero}.querySelectorAll('[aria-label="${label}"] button')].find((b) => b.textContent === "${words}").click()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=stack-it`, 0);
    await until("the page", "window.qtour?.state().page === 'stack-it'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "load", "wire", "tubes", "classes", "heat", "stage", "who", "try"]);
    await until("the stack", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.state`)).toBe("cab-4x12 2 parallel amp-head 6 3");
    expect(await read("Load ")).toBe("4 Ω on the 4 Ω tap");
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff sounding", `${hero}.dataset.sound === "on"`);
    const near = Number.parseInt(await read("Where you stand "), 10);
    await page(`(() => { const s = [...${hero}.querySelectorAll('input[type="range"]')].at(-1); s.value = "24"; s.dispatchEvent(new Event("input")); })()`);
    expect(Number.parseInt(await read("Where you stand "), 10)).toBe(near - 18); // 3 m to 24 m: three doublings, 6 dB each
    expect(await read("Arrives ")).toBe("70 ms late");
    await seg("How many", "3");
    expect(await read("Where you stand ")).toBe("silence");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="stage"]').scrollIntoView({ block: "center" }), 0)`);
    const last = `document.querySelector('[data-part="stage"] [data-figure-id="stack-stage"]')`;
    await until("the wall of four", `${last}.dataset.figure === "on" && !!${last}.dataset.state`);
    expect(await page<string>(`${last}.dataset.state`)).toBe("cab-4x12 4 series qsc-pld4-5 8 2");
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/rooms.html");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
