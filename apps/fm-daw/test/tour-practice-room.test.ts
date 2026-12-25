// Tour page "Practice room" (#7509, brief 12), on a phone in headless Chrome: the hero is a room of your own with three
// friends invited, silent until Hear the room is tapped; the tap walks them in and counts in, and the studio's own shared
// clock settles each friend's computer to within a few milliseconds of yours. Further down, heard as it comes the far
// friend is late; a loop late puts every note back on the beat. Try it opens a practice room.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the clocks settle in real time, and a three.js room further down
useBrowser();

// with Reduce Motion on (as GitHub's Macs have it) the figures are still pictures, and Hear the room still has to run the room (#8418)
test.skipIf(!hasChrome).each(["no-preference", "reduce"])("Practice room: invite, join and count in on one clock, then hear the band a loop late (motion: %s)", async (motion) => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const fig = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="jam-clock"]')`;
  // a miss says each clock's figure as it stands and the frames drawn since the page loaded: GitHub's Macs never settle (#8418)
  const seen = `({ frames: window.framesSeen, ms: Math.round(performance.now() - window.framesFrom), page: document.visibilityState, audio: window.audios?.map((c) => [c.state, c.currentTime]), hero: (({ top, bottom }) => [top, bottom, innerHeight, scrollY].map(Math.round))(document.querySelector('[data-part="hero"] [data-figure-id="jam-clock"]').getBoundingClientRect()), figures: ["hero", "hear"].map((p) => document.querySelector(\`[data-part="\${p}"] [data-figure-id="jam-clock"]\`)).map((f) => f && { ...f.dataset, says: f.querySelector(".lf-read")?.textContent }) })`;
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, seen, 100)
    .catch((e: Error) => { e.message += `; page: ${tab.noise.slice(-8).join(" | ") || "no errors"}`; throw e; });
  const read = (part: string, name: string) => page<string>(`[...${fig(part)}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  const press = (part: string, words: string) => page(`[...${fig(part)}.querySelectorAll("button")].find((b) => b.textContent === "${words}").click()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=practice-room`, 0);
    await page("(window.framesSeen = 0, window.framesFrom = performance.now(), requestAnimationFrame(function count() { window.framesSeen++; requestAnimationFrame(count); }), window.audios = [], window.AudioContext = class extends AudioContext { constructor(...a) { super(...a); window.audios.push(this); } }, 0)");
    await until("the page", "window.qtour?.state().page === 'practice-room'");
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others")).toEqual(["hero", "invite", "join", "count", "hear", "room", "who", "try"]);
    const hero = fig("hero");
    await until("the room", `${hero}.dataset.figure === "on" && !!${hero}.dataset.state`);
    expect(await page<string>(`${hero}.dataset.state`)).toBe("invite loop on 1");
    expect(await page<string>(`${hero}.dataset.sound`)).toBe("off");
    expect(await read("hero", "Room ")).toStartWith("Friday practice, 1 of 4 seats");

    await press("hero", "Hear the room");
    await until("the sound on and the count-in", `${hero}.dataset.sound === "on" && ${hero}.dataset.state.startsWith("count")`);
    await until("every friend in, clocks settled", `${hero}.dataset.state === "count loop on 4" && ${hero}.dataset.clock === "settled"`);
    expect(await read("hero", "Room ")).toStartWith("Friday practice, 4 of 4 seats");
    await press("hero", "Stop");
    await until("the sound off", `${hero}.dataset.sound === "off"`);

    await page(`(document.querySelector('[data-part="hear"]').scrollIntoView({ block: "center" }), 0)`);
    const hear = fig("hear");
    await until("the band as it comes", `${hear}.dataset.figure === "on" && ${hear}.dataset.state === "play now on 4"`);
    await until("Kit heard late", `/Kit (\\d+) ms/.test([...${hear}.querySelectorAll(".lf-read > span")].at(-1).textContent)`);
    const kit = Number(/Kit (\d+) ms/.exec(await read("hear", "Off the beat "))![1]);
    expect(kit).toBeGreaterThan(60);
    await press("hear", "A loop late");
    await until("every note on the beat a loop late", `/Sam 0 ms, Ada 0 ms, Kit 0 ms/.test([...${hear}.querySelectorAll(".lf-read > span")].at(-1).textContent)`);
    expect(await read("hear", "You hear them ")).toBe("on the beat, 4.8 s behind (one loop)");

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/jam.html?start=keys");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
