// Tour page "One account, every room." (#7509, brief 11), on a phone in headless Chrome: the map is silent until Play
// the map is tapped, a locked door says to sign in until Show signed in opens it, the Green Room column on the phone
// carries a tap over to the laptop, and Try it goes to the front door.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: one journey through a phone tab that mounts the map's audio and the Green Room column on CI
useBrowser();

test.skipIf(!hasChrome)("One account: the map of every door, one sign-in opens the shared rooms, the column follows you", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="room-map"]')`;
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=one-account`, 0);
    await until("the page", "window.qtour?.state().page === 'one-account'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "sign-in", "green-room", "jam", "lesson", "event", "who", "try"]);
    await until("the map", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");

    await page(`${hero}.querySelector('[data-door="playground"]').click()`);
    expect(await page<string>(`${hero}.dataset.picked`)).toBe("playground");
    expect(await page<string>(`${hero}.querySelector(".rm-card a").textContent`)).toBe("Sign in and open it");
    await page(`[...${hero}.querySelectorAll(".lf-seg button")].find((b) => b.textContent === "Show signed in").click()`);
    expect(await page<string>(`${hero}.dataset.signed`)).toBe("1");
    expect(await page<string>(`${hero}.querySelector(".rm-card a").getAttribute("href")`)).toBe("/jam.html");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the map sounding", `${hero}.dataset.sound === "on"`);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the map stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="green-room"]').scrollIntoView({ block: "center" }), 0)`);
    const col = `document.querySelector('[data-part="green-room"] [data-figure-id="green-column"]')`;
    await until("the column", `${col}.dataset.figure === "on"`);
    await page(`${col}.querySelector('.gc-screen button[aria-label="Open QPedals & QAmps on the phone"]').click()`);
    await until("the laptop following", `${col}.dataset.recent === "amps"`);
    expect(await page<string[]>(`[...${col}.querySelectorAll(".gc-screen")].map((s) => s.querySelector(".gc-sec:nth-of-type(2) button")?.getAttribute("aria-label") ?? "")`))
      .toEqual(["Open QPedals & QAmps on the phone", "Open QPedals & QAmps on the laptop"]);

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/door.html");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
