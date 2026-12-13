// Tour page "Wait, is that your robot?" (#7509, brief 6), on a phone in headless Chrome: the hero seats a robot (the desk's
// drum machine), a friend and you; nothing sounds until Play is tapped, then the robot's and the friend's loops, rendered
// by the desk's engine in a worker, join; a pad tap is kept. On the "pull" stop a loose phrase is already played, and
// pulling it all the way onto the eighths puts every note on the beat. Try it opens the desk.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the engine renders two loops in a worker, and a three.js room further down
useBrowser();

test.skipIf(!hasChrome)("Your robot: jam with the drum machine, hear it after a tap, pull a loose phrase onto the beat", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const fig = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="bot-jam"]')`;
  const read = (part: string, name: string) => page<string>(`[...${fig(part)}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=your-robot`, 0);
    await until("the page", "window.qtour?.state().page === 'your-robot'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "robot", "pull", "friend", "room", "notes", "who", "try"]);
    const hero = fig("hero");
    await until("the band", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.state`)).toBe("floor friend,robot,you 100 16 0");
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the robot and the friend playing", `${hero}.dataset.sound === "on" && ${hero}.dataset.band === "on"`);
    await page(`${hero}.querySelector('[data-pad="60"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))`);
    expect(await read("hero", "Your notes ")).toBe("1 kept");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the band stopped", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="pull"]').scrollIntoView({ block: "center" }), 0)`);
    const pull = fig("pull");
    await until("the loose phrase", `${pull}.dataset.figure === "on" && !!${pull}.dataset.state`);
    expect(await page<string>(`${pull}.dataset.state`)).toBe("floor robot,you 0 8 13");
    expect(await read("pull", "Off the beat ")).toBe("42 ms as played, 42 ms as the robot plays them");
    await page(`(() => { const s = ${pull}.querySelector('input[type="range"]'); s.value = "100"; s.dispatchEvent(new Event("input")); })()`);
    expect(await read("pull", "Off the beat ")).toBe("42 ms as played, 0 ms as the robot plays them");

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/desk");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
