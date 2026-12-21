// Plug in (src/studio/plug-in.ts), in headless Chrome over CDP with a pretend mic, at three sizes: the bar's button
// opens the panel with its three ways, the mic goes in and the button lights, the guitar takes its place, a tab nobody
// picked says so, a MIDI keyboard is listed and says what it plays, Unplug takes the sound out, Esc closes the panel.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the jam room is a 3D scene, drawn in software on CI's runners, three times
useBrowser("--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream");

// a MIDI keyboard this browser can see, and a person who shuts the share dialog without picking a tab
const GEAR = `
  localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1");
  const port = Object.assign(new EventTarget(), { name: "Test Keys 49", onmidimessage: null, open: async () => port });
  navigator.requestMIDIAccess = async () => Object.assign(new EventTarget(), { inputs: new Map([["1", port]]), outputs: new Map(), onstatechange: null });
  navigator.mediaDevices.getDisplayMedia = async () => { throw new DOMException("no", "NotAllowedError"); };`;

for (const [name, w, h] of [["phone", 390, 844], ["tablet", 820, 1180], ["laptop", 1280, 800]] as const) {
  test.skipIf(!hasChrome)(`Plug in at a ${name}'s size: mic, guitar, a tab, MIDI, unplug`, async () => {
    const tab = await openTab(chrome.cdp, { w, h });
    const page = <T>(js: string) => tab.eval(js) as Promise<T>;
    await noDraws(tab); // nothing here reads pixels
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: GEAR });
    const pick = (what: string) => page(`document.querySelector('#qs-plug [data-plug="${what}"]').click()`);
    try {
      await load(chrome.cdp, tab, `${vite.url}jam.html?start=keys`, 0);
      await until(tab, `new URLSearchParams(location.search).has("room") && !!window.qjam && !!document.getElementById("play")`, "the room's own page", 60_000);
      await page(`document.getElementById("play").click()`);
      await until(tab, `qjam.state().you.seat === "keys"`, "sat at the keys", 60_000);

      await page(`document.getElementById("plug-open").click()`);
      expect(await page<string[]>(`[...document.querySelectorAll("#qs-plug h3")].map((x) => x.textContent)`)).toEqual(["Add an audio source", "Tap into a sound", "Hook up MIDI"]);
      expect(await page<boolean>(`(() => { const r = document.getElementById("qs-plug").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()`), "inside the screen").toBe(true);
      await until(tab, `qjam.plugIn().gear.includes("Test Keys 49")`, "the MIDI keyboard listed");
      expect(await page<string>(`qjam.plugIn().midi`)).toContain("Plays the");

      await pick("mic");
      await until(tab, `qjam.plugIn().now === "mic" && document.getElementById("plug-open").classList.contains("in")`, "the mic in", 30_000);
      await until(tab, `!document.querySelector('#qs-plug [data-plug="guitar"]').disabled`, "ready for the next");
      await pick("guitar");
      await until(tab, `qjam.plugIn().now === "guitar"`, "the guitar in the mic's place", 30_000);
      await until(tab, `!document.querySelector('#qs-plug [data-plug="tab"]').disabled`, "ready for the next");
      await pick("tab");
      await until(tab, `qjam.plugIn().said.includes("no tab was shared")`, "why the tab didn't go in", 30_000);
      expect(await page(`qjam.plugIn().now`)).toBeNull();

      await pick("line");
      await until(tab, `qjam.plugIn().now === "line"`, "the line in", 30_000);
      await until(tab, `!!document.querySelector(".qs-plug-now:not([hidden]) .out") && !document.querySelector('#qs-plug [data-plug="line"]').disabled`, "its Unplug");
      await page(`document.querySelector(".qs-plug-now .out").click()`);
      await until(tab, `qjam.plugIn().now === null && document.querySelector(".qs-plug-now").hidden`, "unplugged", 30_000);

      await page(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }))`);
      expect(await page<boolean>(`qjam.plugIn().open`)).toBe(false);
      expect(await page<string | null>(`qjam.state().you.seat`), "Esc shut the panel alone").toBe("keys");
    } finally { await tab.close(); }
  });
}
