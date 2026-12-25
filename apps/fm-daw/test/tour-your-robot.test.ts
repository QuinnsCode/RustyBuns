// Tour page "Wait, is that your robot?" (#7509, brief 6), on a phone in headless Chrome: the hero seats a robot (the desk's
// drum machine), a friend and you; nothing sounds until Play is tapped, then the robot's and the friend's loops, rendered
// by the desk's engine in a worker, join; a pad tap is kept. On the "pull" stop a loose phrase is already played, and
// pulling it all the way onto the eighths puts every note on the beat. Try it opens the desk.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the engine renders two loops in a worker, and a three.js room further down
// a press from a script is no gesture, and without one Chrome holds the sound, and the clock the band keeps, at 0
useBrowser("--autoplay-policy=no-user-gesture-required");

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

// With Reduce Motion on the picture draws no frames of its own until its sound is on, and a tap still lands when it was
// tapped (#8435). Where a tap landed is read off the picture: its ring, the only circle 6 px round.
test.skipIf(!hasChrome).each(["no-preference", "reduce"])("Your robot: taps land where they were tapped, with the band on or off (motion: %s)", async (motion) => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    const p = CanvasRenderingContext2D.prototype, { arc, clearRect } = p;
    p.clearRect = function (...a) { this.canvas.rings = []; this.canvas.drawn = (this.canvas.drawn ?? 0) + 1; return clearRect.apply(this, a); };
    p.arc = function (...a) { if (a[2] === 6) this.canvas.rings?.push(a[0]); return arc.apply(this, a); };
  })()` });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const hero = `document.querySelector('[data-part="hero"] [data-figure-id="bot-jam"]')`;
  const drawnIn = (ms: number) => page<number>(`(async () => { const c = ${hero}.querySelector("canvas"), was = c.drawn; await new Promise((r) => setTimeout(r, ${ms})); return c.drawn - was; })()`); // sleep: counts the frames drawn in a fixed stretch of time
  /** Four taps, uneven, and how far (beats) each landed from where the time since the first says it should. */
  const tapFour = () => page<{ gaps: number[]; off: number[] }>(`(async () => {
    const fig = ${hero}, c = fig.querySelector("canvas"), at = [];
    fig.querySelector("[data-clear]").click();
    for (const wait of [0, 300, 700, 450]) {
      await new Promise((r) => setTimeout(r, wait)); // sleep: the uneven gaps between taps are what the test measures
      at.push(performance.now());
      fig.querySelector('[data-pad="60"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    }
    const bpm = Number(/(\\d+) BPM/.exec(fig.querySelector(".lf-read").textContent)[1]), span = c.getBoundingClientRect().width - 74;
    const gaps = c.rings.map((x) => ((((x - c.rings[0]) / span) * 8) + 8) % 8);
    const off = gaps.map((g, i) => { const d = Math.abs(g - (((at[i] - at[0]) * bpm) / 60000) % 8); return Math.min(d, 8 - d); });
    return { gaps, off };
  })()`);
  const landed = async () => {
    const { gaps, off } = await tapFour();
    expect(gaps).toHaveLength(4);
    expect(Math.max(...off), `taps landed at ${gaps.map((g) => g.toFixed(2)).join(", ")} beats after the first`).toBeLessThan(0.3);
  };
  try {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=your-robot`, 0);
    await until("the band", `${hero}?.dataset.figure === "on" && !!${hero}.querySelector("[data-play]") && ${hero}.querySelector("canvas").drawn > 0`);
    await page(`(${hero}.scrollIntoView({ block: "center" }), 0)`);
    await landed();
    if (motion === "reduce") expect(await drawnIn(500)).toBe(0);

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the band playing", `${hero}.dataset.sound === "on" && ${hero}.dataset.band === "on"`);
    expect(await drawnIn(500)).toBeGreaterThan(3);
    await landed();

    await page(`${hero}.querySelector("[data-play]").click()`);
    await until("the band stopped", `${hero}.dataset.sound === "off" && ${hero}.dataset.band === "off"`); // faded out and ended
    if (motion === "reduce") expect(await drawnIn(500)).toBe(0);
  } finally { await tab.close(); }
});
