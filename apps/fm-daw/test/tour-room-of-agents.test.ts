// Tour page "Built by a room full of agents." (#7509, brief 10), on a phone in headless Chrome: the hero is the office
// floor from the repo's real history; nothing sounds until Hear it is tapped, and the same button stops it. On the
// "going green" stop, the clock run to the end has every one of #7546's checks green and the PR merged at 9:39. Try it
// goes to the public repo.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the page loads an amp bake and the robot's band further down
useBrowser();

test.skipIf(!hasChrome)("Room of agents: the floor plays after a tap, a real PR goes green, Try it opens the repo", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const fig = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="agent-floor"]')`;
  const read = (part: string, name: string) => page<string>(`[...${fig(part)}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=room-of-agents`, 0);
    await until("the page", "window.qtour?.state().page === 'room-of-agents'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "floor", "green", "landed", "engine", "shared", "who", "try"]);
    const hero = fig("hero");
    await until("the floor", `${hero}.dataset.figure === "on" && !!${hero}.querySelector("[data-play]")`);
    expect(await page<string>(`${hero}.dataset.state`)).toStartWith("floor ");
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the floor playing", `${hero}.dataset.sound === "on"`);
    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the floor quiet", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="green"]').scrollIntoView({ block: "center" }), 0)`);
    const green = fig("green");
    await until("the checks", `${green}?.dataset.figure === "on" && !!${green}.querySelector('input[type="range"]')`);
    await page(`(() => { const s = ${green}.querySelector('input[type="range"]'); s.value = "1"; s.dispatchEvent(new Event("input")); })()`);
    expect(await page<string>(`${green}.dataset.state`)).toBe("checks 16/16");
    expect(await read("green", "Merged ")).toBe("at 9:39");

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("https://github.com/QuinnsCode/RustyBuns");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
