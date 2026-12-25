// The studio room, in headless Chrome over CDP: you stand up from the keys and see the room (#8286: one pixel of your own
// figure that was not a number, spread by the bloom, drew it black), Esc closes You without pausing the room (#8287), and
// in the lobby You > Sound says its levels are set inside a room, with no one's name or lights in it (#8175).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until, type Tab } from "../../../scripts/chrome.ts";
import { chrome, draws, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: a jam room with its bloom in software GL on CI's runners
useBrowser();

/** How much of the page is black (0 to 1), from a screenshot: the room skips drawing some frames, and its canvas reads empty in those. */
async function black(tab: Tab): Promise<number> {
  const { data } = await tab.call("Page.captureScreenshot", { format: "png" });
  return tab.eval<number>(`(async () => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64,${data}")).blob());
    const pen = Object.assign(document.createElement("canvas"), { width: 50, height: 35 }).getContext("2d");
    pen.drawImage(img, 0, 0, 50, 35);
    const d = pen.getImageData(0, 0, 50, 35).data;
    let n = 0;
    for (let p = 0; p < d.length; p += 4) if (d[p] + d[p + 1] + d[p + 2] < 12) n++;
    return n / (d.length / 4);
  })()`);
}

test.skipIf(!hasChrome)("stand up and see the room, Esc closes You alone, and the lobby's Sound is about no room", async () => {
  const t0 = performance.now(); let was = t0;
  const step = (name: string) => { const t = performance.now(); console.log(`[step] ${name}: ${((t - was) / 1000).toFixed(1)} s`); was = t; };
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  await noDraws(tab);
  // three.js tells its devtools hook about each scene it makes: kept, so the test can reach your figure
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.scenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => { if (e.detail.isScene) window.scenes.push(e.detail); });` });
  // medium: the lightest graphics with the bloom on
  await load(chrome.cdp, tab, `${vite.url}jam.html?room=stand-up&studio=live-room&quality=medium&sit=keys`, 0);
  step("load");
  await until(tab, `!!window.qjam && !!document.getElementById("play")?.getClientRects().length`, "the room's Enter", 60_000);
  step("Enter shown");
  await page(`document.getElementById("play").click()`);
  await until(tab, `qjam.state().you.seat === "keys"`, "a seat at the keys");
  step("seated");
  await page(`qjam.stand()`);
  await until(tab, `qjam.state().you.seat === null && qjam.cameraStill()`, "the camera behind you, at rest", 60_000);
  step("camera still");
  // the bug needed one edge pixel whose colour was read a hair below zero, which most frames don't have: here your whole
  // figure's is, so the first picture tells. (Much below zero, the look's root has a minus on both sides and comes out fine.)
  expect(await page<number>(`(() => {
    let n = 0;
    for (const scene of scenes) scene.traverse(({ geometry }) => {
      const { surface, color } = geometry?.attributes ?? {};
      if (surface && color) { color.array.fill(-0.0005); color.needsUpdate = true; n++; }
    });
    return n;
  })()`)).toBeGreaterThan(0);
  const size = (width: number, height: number) => tab.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await size(400, 280);
  expect(await black(tab)).toBeGreaterThan(0.4); // no room drawn: all black but the page's own words and buttons
  step("undrawn");
  await draws(tab, true);
  // one picture is enough, unless it caught a frame the room skipped
  let dark = 1;
  for (let i = 0; i < 3 && dark > 0.25; i++) { dark = await black(tab); step(`shot ${i}`); }
  console.log("[black]", dark);
  await draws(tab, false);
  await size(1000, 700);
  step("draws off");
  expect(dark).toBeLessThan(0.25);

  const esc = () => page(`void document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }))`);
  await page(`document.getElementById("qs-you").click()`);
  expect(await page<boolean>("qjam.you().open")).toBe(true);
  await esc();
  expect(await page<{ you: boolean; phase: string }>(`({ you: qjam.you().open, phase: qjam.states().phase })`)).toEqual({ you: false, phase: "play" });
  step("Esc closes You");
  // with nothing over the room, Esc still pauses it
  await esc();
  expect(await page<string>("qjam.states().phase")).toBe("menu");
  step("Esc pauses");

  await load(chrome.cdp, tab, `${vite.url}jam.html`, 0);
  step("lobby load");
  await until(tab, `!!window.qjam && !!document.getElementById("qs-you")`, "the lobby", 60_000);
  step("lobby up");
  await page(`qjam.you("sound")`);
  const sound = await page<string>(`document.querySelector('#qs-you-panel div[data-section="sound"]').innerText`);
  expect(sound).toContain("are set inside a room");
  expect(sound).not.toMatch(/Just you|Lights|Loudest/);
  step("sound read");
});
