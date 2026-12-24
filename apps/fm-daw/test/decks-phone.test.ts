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
const MIX = ["ch2-fader", "ch3-fader", "ch2-low", "ch3-high", "ch2-cue", "f1-on", "crossfader", "ch2-filter", "ch2-xf", "ch3-filter", "ch3-xf"].map((s) => `.mx [data-signal=${s}]`);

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
    // a flip switch steps to its next position wherever it's tapped: on each word, three taps go all the way round
    for (const sw of ["ch2-filter", "ch3-xf"]) {
      const q = `.mx [data-signal=${sw}]`, lever = () => tab.eval<number>(`Number(document.querySelector('${q} .mx-lever').dataset.at)`);
      for (const part of [1 / 6, 1 / 2, 5 / 6]) {
        const was = await lever();
        const p = await tab.eval<{ x: number; y: number }>(`(() => { const e = document.querySelector('${q}'); e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width * ${part}, y: r.y + r.height * 0.6 }; })()`);
        await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] });
        await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await waitFor(tab, `${sw} to step on from ${was}`, `document.querySelector('${q} .mx-lever').dataset.at === '${(was + 1) % 3}'`);
      }
    }
    // while MIDI learns, a tap on a switch's word picks that position to pair, and the switch stays put
    const xf = "document.querySelector('.mx [data-signal=ch3-xf] .mx-lever').dataset.at", before = await tab.eval<string>(xf);
    const y = await tab.eval<{ x: number; y: number }>("(() => { qdecks.midi.show(true); const r = document.querySelector('.mx [data-signal=ch3-xf] button:last-of-type').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
    await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [y] });
    await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await tab.eval<string | null>("qdecks.state().midi.armed")).toBe("mixer: ch3-xf: Y");
    expect(await tab.eval<string>(xf)).toBe(before);
    await tab.eval("qdecks.midi.show(false)");
    const lib = () => tab.eval<boolean>("!document.querySelector('.dj-lib').hidden");
    await tab.eval("(document.getElementById('dj').scrollTop = 0, document.querySelector('.dj-lib-open').click())");
    expect(await lib()).toBe(true);
    await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 70, y: 80 }] });
    await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await lib()).toBe(false);
    await tab.close();
  }
});
