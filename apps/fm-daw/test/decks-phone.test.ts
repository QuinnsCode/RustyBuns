// The decks on an iPhone XR in Safari, upright (414 × 719) and on its side (896 × 364): what a DJ plays with is big enough
// for a fingertip and gets the tap itself, sideways two of the three pieces show together, and the library is a sheet that
// a press beside it puts away.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor, warmPage } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the decks page loads twice, in software GL on CI
useBrowser("--autoplay-policy=no-user-gesture-required");
warmPage("decks.html", "!!window.qdecks");

const HAND = ["cue", "play", "sync", "hot-cue-1", "hot-cue-4", "loop-4", "tempo"].map((s) => `.dj-a [data-signal=${s}]`);
const MIX = ["ch2-fader", "ch3-fader", "ch2-low", "ch3-high", "ch2-cue", "f1-on", "crossfader"].map((s) => `.mx [data-signal=${s}]`);

test.skipIf(!hasChrome)("the decks on a phone: finger-sized controls both ways up, and the library a sheet", async () => {
  for (const [w, h] of [[414, 719], [896, 364]] as const) {
    const tab = await openTab(chrome.cdp, { w, h }, true);
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
    await waitFor(tab, "the decks", "!!window.qdecks");
    await tab.eval("qdecks.start()");
    await waitFor(tab, "the phone's faces", "document.querySelectorAll('#dj .phone-face').length === 3");
    // each control scrolled to the middle of the screen: 36 px or more on its short side, and a tap there lands on it
    const small = await tab.eval<string[]>(`${JSON.stringify([...HAND, ...MIX])}.flatMap((q) => {
      const e = document.querySelector(q);
      if (!e) return [q + " missing"];
      e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return Math.min(r.width, r.height) >= 36 && e.contains(hit) ? [] : [q + " " + Math.round(r.width) + "x" + Math.round(r.height) + " " + (hit?.className ?? "")];
    })`);
    expect(small).toEqual([]);
    expect(await tab.eval<number>("Math.round(document.querySelector('.dj-row').clientWidth / document.querySelector('.dj-a').getBoundingClientRect().width)")).toBe(w > h ? 2 : 1);
    const lib = () => tab.eval<boolean>("!document.querySelector('.dj-lib').hidden");
    await tab.eval("(document.getElementById('dj').scrollTop = 0, document.querySelector('.dj-lib-open').click())");
    expect(await lib()).toBe(true);
    await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 70, y: 80 }] });
    await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await lib()).toBe(false);
    await tab.close();
  }
});
