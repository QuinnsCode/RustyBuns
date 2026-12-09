// Tour page "Build the pedal you played" (#7509, brief 4), on a phone in headless Chrome: the hero's pedal is silent
// until Play is tapped, the footswitch flips it to bypass and back, the parts list lights one kind of part, and Try it
// goes into Q Builder.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: one journey through a phone tab that mounts the pedal's audio and the board figures in software on CI
useBrowser();

test.skipIf(!hasChrome)("Build the pedal: stomp Q Dist, hear it after a tap, then its parts on the board", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="pedal-play"]')`;
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=build-the-pedal`, 0);
    await until("the page", "window.qtour?.state().page === 'build-the-pedal'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "schematic", "signal", "copper", "parts", "fab", "test", "who", "try"]);
    await until("the pedal", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    expect(await page<string>(`${hero}.dataset.on`)).toBe("1");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff sounding", `${hero}.dataset.sound === "on"`);
    await page(`${hero}.querySelector("[data-stomp]").click()`);
    expect(await page<string>(`${hero}.dataset.on`)).toBe("0");
    expect(await page<string>(`${hero}.querySelector(".lf-read").textContent`)).toContain("Bypass");
    await page(`${hero}.querySelector("[data-stomp]").click()`);
    expect(await page<string>(`${hero}.dataset.on`)).toBe("1");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff stopped", `${hero}.dataset.sound === "off"`);

    const parts = `document.querySelector('[data-part="parts"] [data-figure-id="pedal-parts"]')`;
    await page(`(${parts}.scrollIntoView({ block: "center" }), 0)`); // the figure itself: on a phone the stop's words push it below the fold
    await until("the parts list", `${parts}.dataset.figure === "on" && ${parts}.dataset.kind === "res"`);
    await page(`${parts}.querySelector('button[data-id="semi"]').click()`);
    expect(await page<string[]>(`[...${parts}.querySelectorAll(".pp-list li")].map((li) => li.querySelector(".pp-refs").textContent)`))
      .toEqual(expect.arrayContaining(["D1 D2", "LED1"]));
    // a box above it grows and pushes it 200 px past the screen's edge, in a browser with no scroll anchoring (#7639):
    // it stays on, not freed under you
    await page(`(document.documentElement.style.overflowAnchor = "none", document.querySelector('[data-part="parts"]').style.marginTop = (innerHeight + 200 - ${parts}.getBoundingClientRect().top) + "px", 0)`);
    await page(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))`);
    expect(await page<[string, number]>(`[${parts}.dataset.figure, Math.round(${parts}.getBoundingClientRect().top - innerHeight)]`)).toEqual(["on", 200]);
    await page(`(document.querySelector('[data-part="parts"]').style.marginTop = "", document.documentElement.style.overflowAnchor = "", 0)`);

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/builder.html");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
