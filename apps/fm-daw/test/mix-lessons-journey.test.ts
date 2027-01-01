// Learn's Sound and mixing path (#8185), walked on a phone in headless Chrome: its lessons are on its page in order,
// and in each the figure renders the desk's own song, plays it, and answers a control the way its lesson says. The page
// never scrolls sideways, and stopping a figure's sound stops it. The first lesson is then finished and ticked.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: fourteen page loads, and the song rendered in a worker on twelve of them
useBrowser("--autoplay-policy=no-user-gesture-required");

/** Each lesson, its figure, the sliders to move by their label (or a button to press), and what the readout then says. */
const WALK = [
  { id: "mix-what", figure: "mix-faders", press: "Drums buried", move: {}, says: /Mix average-2\d\.\d dBFS/ },
  { id: "mix-headroom", figure: "mix-headroom", move: { "Every track": 9 }, says: /Headroomnone.*Clipped0\.\d+% of the time/ },
  { id: "mix-pan", figure: "mix-pan", move: { "Keys pan": -0.5, "Pad's right side late": 5 }, says: /Keys left-0\.7 dB.*Keys right-8\.3 dB.*Pad on one speaker-4\.9 dB/ },
  { id: "mix-ear", figure: "mix-ear", press: "Only the window", move: { Window: 100 }, says: /Middle12 kHz.*Turned up\+/ },
  { id: "mix-cut", figure: "mix-cut", move: { "Bell at": 72, Gain: -12 }, says: /The ring is gone/ },
  { id: "mix-shape", figure: "mix-shape", press: "Drums", move: { "Low (120 Hz)": 6, "Mid (1 kHz)": 6, "High (8 kHz)": 6 }, says: /makes it\+3\.2 dB to the ear/ },
  // the time sliders count 60 even steps: Attack 0.1 to 100 ms, Release 10 ms to 1 s
  { id: "mix-comp", figure: "mix-comp", move: { Ratio: 1 }, says: /Most taken off0\.0 dB.*Peak-5\.6 → -5\.6 dBFS/ },
  { id: "mix-comp-two", figure: "mix-comp-two", press: "Uneven bass", move: { Release: 23 }, says: /12\.0 → 3\.\d dB.*The notes sit at one level/ },
  { id: "mix-room", figure: "mix-room", move: { "Pad reverb": 0 }, says: /Pad, at 1\.00 × the even distance.*Reverb after one beat-20\.3 dB/ },
  { id: "mix-delay", figure: "mix-delay", move: { Nudge: 40 }, says: /Delay421 ms.*Echoes until 60 dB down10.*40 ms late/ },
  { id: "mix-bus", figure: "mix-bus", press: "On the bus", move: {}, says: /The pad moves by4\.2 dB.*It dips each time the drums hit/ },
  { id: "mix-small", figure: "mix-small", press: "Phone", move: { "Bass drive": 12 }, says: /The bass on a phone-22\.5 dB/ },
] as const;

test.skipIf(!hasChrome)("the mixing lessons on a phone: each figure plays the song and answers its controls", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 800 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 40_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html?path=mix`, 0);
    await until("the path's page", `!!document.querySelector('.lb-volume[data-path="mix"] a[data-lesson]')`);
    expect(await page<string[]>(`[...document.querySelectorAll('.lb-volume[data-path="mix"] .lb-lessons a[data-lesson]')].map((a) => a.dataset.lesson)`)).toEqual(WALK.map((l) => l.id));
    for (const l of WALK) {
      const fig = `document.querySelector('[data-figure-id="${l.figure}"]')`;
      await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${l.id}`, 0);
      await until(`${l.id}'s song`, `${fig}?.dataset.mixed === "ready"`);
      expect(await page<string>(`${fig}.dataset.sound`)).toBe("off");
      await page(`${fig}.querySelector("[data-play]").click()`);
      expect(await page<string>(`${fig}.dataset.sound`)).toBe("on");
      await page(`(() => {
        const press = ${JSON.stringify("press" in l ? l.press : null)}, move = ${JSON.stringify(l.move)};
        if (press) [...${fig}.querySelectorAll("button")].find((b) => b.textContent === press).click();
        for (const row of ${fig}.querySelectorAll(".lf-row")) {
          const v = move[row.querySelector("label").textContent];
          if (v !== undefined) { const i = row.querySelector("input"); i.value = String(v); i.dispatchEvent(new Event("input")); }
        }
      })()`);
      await until(`${l.id} answers ${l.says}`, `${l.says}.test(${fig}.querySelector(".lf-read").textContent)`);
      await page(`${fig}.querySelector("[data-play]").click()`);
      expect(await page<string>(`${fig}.dataset.sound`)).toBe("off");
      expect(await page<number>(`(document.querySelectorAll(".lc details").forEach((d) => (d.open = true)), document.documentElement.scrollWidth - innerWidth)`)).toBeLessThanOrEqual(0);
      if (l.id === "mix-what") await page("qlearn.finish()");
    }
    await load(chrome.cdp, tab, `${vite.url}door.html?path=mix`, 0);
    await until("the first lesson's tick", `!!document.querySelector('.lb-volume[data-path="mix"] a.done[data-lesson="mix-what"]')`);
  } finally { await tab.close(); }
});
