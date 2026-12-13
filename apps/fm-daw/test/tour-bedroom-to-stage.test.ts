// Tour page "Bedroom to the big stage" (#7509, brief 9), on a phone in headless Chrome: the hero starts in the bedroom,
// silent until Play, then the desk's band (rendered in a worker) plays through the room. Switching to the festival field
// makes it louder and almost all direct sound; walking back in the bedroom hardly changes the level, while out in the
// field the room's share stays near nothing. Filling the sound stage with a crowd shortens its ring. Try it opens the
// studio builder.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the desk's engine renders the band in a worker before it plays
useBrowser();

test.skipIf(!hasChrome)("Bedroom to the big stage: one song in four rooms, heard after a tap, louder and drier outdoors", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const fig = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="room-hear"]')`;
  const slide = (part: string, i: number, v: number) => page(`(() => { const s = ${fig(part)}.querySelectorAll('input[type="range"]')[${i}]; s.value = "${v}"; s.dispatchEvent(new Event("input")); })()`);
  const num = (part: string, key: string) => page<number>(`Number(${fig(part)}.dataset.${key})`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=bedroom-to-stage`, 0);
    await until("the page", "window.qtour?.state().page === 'bedroom-to-stage'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "bedroom", "live", "stage", "field", "back", "who", "try"]);
    const hero = fig("hero");
    await until("the rooms", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.state`)).toBe("bedroom 1.8 1");
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the band playing in the room", `${hero}.dataset.sound === "on" && ${hero}.dataset.band === "on"`);
    const bedroom = { db: await num("hero", "db"), share: await num("hero", "share") };
    await slide("hero", 0, 3.4);
    expect(Math.abs(await num("hero", "db") - bedroom.db)).toBeLessThan(2);
    expect(bedroom.share).toBeGreaterThan(0.5);

    await page(`${hero}.querySelector('.lf-seg button[data-id="field"]').click()`);
    expect(await page<string>(`${hero}.dataset.state`)).toBe("field 16.0 800");
    expect(await num("hero", "db")).toBeGreaterThan(bedroom.db + 10);
    expect(await num("hero", "share")).toBeLessThan(0.1);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the band stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="stage"]').scrollIntoView({ block: "center" }), 0)`);
    const stage = fig("stage");
    await until("the sound stage", `${stage}.dataset.figure === "on" && !!${stage}.dataset.state`);
    expect(await page<string>(`${stage}.dataset.state`)).toBe("stage 9.0 0");
    const empty = await num("stage", "rt");
    await slide("stage", 1, 90);
    expect(await num("stage", "rt")).toBeLessThan(empty);

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/rooms.html");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
