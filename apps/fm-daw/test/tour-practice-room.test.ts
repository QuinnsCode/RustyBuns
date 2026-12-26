// Tour page "Practice room" (#7509, brief 12), on a phone in headless Chrome: the hero is a room of your own with three
// friends invited, silent until Hear the room is tapped; the tap walks them in and counts in, and the studio's own shared
// clock settles each friend's computer to within a few milliseconds of yours. Further down, heard as it comes the far
// friend is late; a loop late puts every note back on the beat. Try it opens a practice room.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the clocks settle in real time, and a three.js room further down
useBrowser();

// with Reduce Motion on the figures are still pictures, and Hear the room still has to run the room (#8435)
test.skipIf(!hasChrome).each(["no-preference", "reduce"])("Practice room: invite, join and count in on one clock, then hear the band a loop late (motion: %s)", async (motion) => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const fig = (part: string) => `document.querySelector('[data-part="${part}"] [data-figure-id="jam-clock"]')`;
  const read = (part: string, name: string) => page<string>(`[...${fig(part)}.querySelectorAll(".lf-read > span")].find((s) => s.firstChild.textContent === "${name}")?.lastChild.textContent ?? ""`);
  const press = (part: string, words: string) => page(`[...${fig(part)}.querySelectorAll("button")].find((b) => b.textContent === "${words}").click()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=practice-room`, 0);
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
    // a picture above mounts late on a slow machine, grows 700 px and pushes this one off the screen, where it rests: go
    // after it, as a reader would (#8450). On screen it has to run by itself.
    const follow = `((r) => { if (r.top > innerHeight || r.bottom < 0) ${hear}.scrollIntoView({ block: "center" }); })(${hear}.getBoundingClientRect())`;
    await until("Kit heard late", `${follow}, /Kit (\\d+) ms/.test([...${hear}.querySelectorAll(".lf-read > span")].at(-1).textContent)`);
    const kit = Number(/Kit (\d+) ms/.exec(await read("hear", "Off the beat "))![1]);
    expect(kit).toBeGreaterThan(60);
    await press("hear", "A loop late");
    await until("every note on the beat a loop late", `/Sam 0 ms, Ada 0 ms, Kit 0 ms/.test([...${hear}.querySelectorAll(".lf-read > span")].at(-1).textContent)`);
    expect(await read("hear", "You hear them ")).toBe("on the beat, 4.8 s behind (one loop)");

    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/jam.html?start=keys");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
    // the first room's sound was closed when it scrolled away, and nothing asked anything of it after
    expect(tab.noise.filter((n) => n.includes("AudioContext"))).toEqual([]);
  } finally { await tab.close(); }
});
