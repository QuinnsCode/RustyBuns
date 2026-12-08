// Tour page "Every dimension" (#7509, brief 2), on a phone in headless Chrome: the hero's riff shows all five views
// with their switches on, nothing sounds until Play is tapped, a switch hides its view, and the last stop is the room
// and the players alone. Then Try it goes into the studio.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: two three.js rooms with avatars drawn in software on CI
useBrowser();

test.skipIf(!hasChrome)("Every dimension: one riff, five switchable views, sound only after a tap", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="riff-five"]')`;
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=every-dimension`, 0);
    await until("the page", "window.qtour?.state().page === 'every-dimension'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "wave", "pitches", "circuit", "air", "players", "who", "try"]);
    await until("the riff", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string[]>(`[...${hero}.querySelectorAll(".rf-switches button")].map((b) => b.textContent + ":" + b.getAttribute("aria-pressed"))`))
      .toEqual(["Wave:true", "Pitches:true", "Circuit:true", "Room:true", "Players:true"]);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff sounding", `${hero}.dataset.sound === "on"`);
    await page(`${hero}.querySelector('[data-view="spectrum"]').click()`);
    expect(await page<string>(`${hero}.dataset.views`)).toBe("wave,circuit,room,players");
    expect(await page<boolean>(`[...${hero}.querySelectorAll(".rf-pane")].find((p) => p.querySelector("b").textContent === "Pitches").hidden`)).toBe(true);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the riff stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="players"]').scrollIntoView({ block: "center" }), 0)`);
    const last = `document.querySelector('[data-part="players"] [data-figure-id="riff-five"]')`;
    await until("the room and players", `${last}.dataset.figure === "on"`);
    expect(await page<string>(`${last}.dataset.views`)).toBe("room,players");
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/jam.html?start=keys");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
