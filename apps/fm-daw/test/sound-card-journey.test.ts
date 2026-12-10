// The sound card picker (#7357, src/sound-card.ts) in headless Chrome on Q Amp: a faked 4-in interface with a guitar
// only in input 2. Plugged in, the amp hears input 1 (silence); the bar's sound card button shows a meter per input,
// input 2's moving; pressing it, the amp hears the guitar, and the choice is still there after a reload.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the page cold
useBrowser("--autoplay-policy=no-user-gesture-required");

/**
 * Before the page loads: one interface in and out, its getUserMedia a 4-channel stream with a tone on channel 2 only.
 * Like a real interface it is one card: one context and tone for the page, a new stream off it per call (callers stop
 * their tracks), every node kept on `window`. A context per call, dropped by the fake, sometimes left the picker's
 * stream silent for good (#7654).
 */
const FAKE_CARD = `(() => {
  const md = navigator.mediaDevices;
  const dev = (deviceId, kind, label) => ({ deviceId, kind, label, groupId: "card", toJSON() { return this; } });
  md.enumerateDevices = async () => [dev("card-in", "audioinput", "Test interface 4 in"), dev("card-out", "audiooutput", "Test interface out")];
  let card = null;
  md.getUserMedia = async () => {
    if (!card) {
      const c = new AudioContext(), m = new ChannelMergerNode(c, { numberOfInputs: 4 }), o = new OscillatorNode(c, { frequency: 220 });
      o.connect(m, 0, 1); o.start();
      card = window.__fakeCard = { c, m, o, outs: [] };
    }
    const { c, m } = card;
    const d = new MediaStreamAudioDestinationNode(c, { channelCount: 4, channelCountMode: "explicit", channelInterpretation: "discrete" });
    m.connect(d); card.outs.push(d); await c.resume();
    const t = d.stream.getAudioTracks()[0], own = t.getSettings.bind(t);
    t.getSettings = () => ({ ...own(), deviceId: "card-in", channelCount: 4 });
    return d.stream;
  };
})()`;

test.skipIf(!hasChrome)("picking input 2 of a multi-input interface hears input 2, and the choice is kept", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await noDraws(tab); // Q Amp's 3D stage in software GL kept a loaded runner's page too busy to answer while the meter waited (#7407)
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_CARD });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const loudest = (expr: string) => page<number>(`(async () => { let m = 0; for (let i = 0; i < 10; i++) { m = Math.max(m, ${expr}); await new Promise((r) => setTimeout(r, 50)); } return m; })()`); // sleep: the loudest of ten readings half a second apart, a meter over time

  await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
  await until(tab, "!!window.qamp && !!window.qsound", "Q Amp and its sound card button", 60_000);
  await page("qamp.start()");
  await page(`document.querySelector('[aria-label="Play your guitar (audio input)"]').click()`);
  await until(tab, `qamp.state().source === "guitar" && qamp.rack().devices.length > 0`, "the guitar plugged in");
  await page("new Promise((r) => setTimeout(r, 300))"); // sleep: the riff's last samples leaving the meter's window
  expect(await loudest("qamp.inLevel()")).toBeLessThan(0.01); // input 1: nothing in it

  await page(`document.querySelector(".qs-shell .qs-card-btn").click()`);
  await until(tab, "qsound.state().open && document.querySelectorAll('.qs-card-chs button').length === 4", "a meter per input");
  // the picker opens its own audio and the card's stream again: on a loaded runner its first sound reaches the meters
  // well after the buttons are drawn, so wait for the live jack's meter rather than read it once (#7407)
  // the jack that's live shows; red, it says the picker's context state, the channels and the card's own context
  await until(tab, "(() => { const s = qsound.state(); return s.levels[1] > 0.05 || JSON.stringify({ ctx: s.ctx, channels: s.channels, levels: s.levels, card: window.__fakeCard?.c.state }); })()", "input 2's meter moving");
  expect(await loudest("qsound.state().levels[0]")).toBeLessThan(0.01);

  await page(`document.querySelector('.qs-card-chs button[data-ch="1"]').click()`);
  await until(tab, "qamp.inLevel() > 0.05", "the amp hearing input 2");
  expect(await page<string | null>(`document.querySelector('.qs-card-chs button[data-ch="1"]').getAttribute("aria-pressed")`)).toBe("true");

  await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
  await until(tab, "!!window.qsound", "the page again", 60_000);
  expect(await page<number>("qsound.card().ch")).toBe(1);
});
