// Add a track in the running studio: MIDI gives a piano that plays from the letter keys at once; changing its instrument
// keeps the notes; one kept as mine is there after a reload; the recorded grand is heard; Audio opens the mic on a new
// track and Audio file lands a sound on one. In headless Chrome over CDP (scripts/chrome.ts).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser("--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream");

/** The grand's recordings, which only the deployed Worker has: a second of a tone for each file it asks for. And a WAV to add. */
const SOUNDS = `(() => {
  window.tone = () => {
    const rate = 48000, n = rate, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i * 0.05) * 12000, true);
    return b;
  };
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => String(input instanceof Request ? input.url : input).includes("/samples/grand/") ? Promise.resolve(new Response(window.tone())) : real(input, init);
})();`;

test.skipIf(!hasChrome)("add a MIDI track, play it, change its instrument and keep it: the notes stay and the sound is yours", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: SOUNDS });
  try {
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const press = async (pick: string) => {
      const at = await page<{ x: number; y: number }>(`(() => { const b = (${pick}); b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    };
    const named = (sel: string, text: string) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;
    const start = async () => {
      await load(chrome.cdp, tab, `${vite.url}desk`, 0);
      await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
      await press(`document.querySelector(".gate .play")`);
      await until("the desk", `!document.querySelector(".gate")`);
    };
    const tracks = () => page<{ name: string; notes: number }[]>(`fmdaw.state().tracks`);

    await start();
    const before = await tracks();
    await press(`document.querySelector(".add-track")`);
    await until("the question", `!!document.querySelector('.add-kind[data-kind="midi"]')`);
    await press(`document.querySelector('.add-kind[data-kind="midi"]')`);
    await until("the instruments", `document.querySelectorAll(".add-pick").length > 20`);
    const track = (await tracks()).findIndex((t) => t.name === "Piano");
    expect(before[track].notes).toBe(0); // it took a track holding nothing
    expect((await tracks()).filter((_, i) => i !== track)).toEqual(before.filter((_, i) => i !== track));

    // the letters play it, with no other press first
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyA", key: "a", text: "a" });
    await until("the note held", `!!document.querySelector(".key.down, .km-docked .on")`);
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyA", key: "a" });

    const part = [{ s: 0, l: 1, m: 60, v: 0.8 }, { s: 2, l: 1, m: 63, v: 0.7 }];
    await page(`fmdaw.notes(${track}, ${JSON.stringify(part)})`);
    await press(named(".add-pick > .ghost", "Harp"));
    await until("the harp", `fmdaw.state().tracks[${track}].name === "Harp"`);
    expect(await page<unknown>(`fmdaw.notes(${track})`)).toEqual(part);

    // the recorded grand is in the same list, and picking a bank sound after it takes it off again
    const plays = () => page<string>(`document.querySelector(".track.sel .kind").textContent`);
    // plugins join the list once the server has looked for them, after the bank's own sounds are up
    await until("the grand in the list", `!!(${named(".add-pick > .ghost", "Grand piano (sampled)")})`);
    await press(named(".add-pick > .ghost", "Grand piano (sampled)"));
    await until("the grand", `document.querySelector(".track.sel .kind").textContent === "plugin"`);
    expect(await page<unknown>(`fmdaw.notes(${track})`)).toEqual(part);
    // and heard, in a bounce of its track alone
    await until("the grand up", `(() => { const p = fmdaw.state().tracks[${track}].plays; return p.starting === false && !p.error; })()`);
    const bounced = await page<{ l: number; missed: string[] }>(`fmdaw.mix(${track}, 1)`);
    expect(bounced.missed).toEqual([]);
    expect(bounced.l).toBeGreaterThan(0.001);
    await press(named(".add-pick > .ghost", "Harp"));
    await until("the harp again", `document.querySelector(".track.sel .kind").textContent === "synth"`);
    expect(await plays()).toBe("synth");

    await press(named(".add-tools .ghost", "Keep this one"));
    await start();
    await page(`document.querySelector('.track-name[data-track="${track}"]').click()`);
    await press(named(".toolbar .ghost", "Instrument"));
    await until("the list", `!!document.querySelector(".add-tools")`);
    await press(named(".add-tools .seg button", "Mine"));
    await until("the harp in Mine", `!!(${named(".add-pick > .ghost", "Harp")})`);

    // Audio opens the mic on a track of its own; Audio file lands a sound on the next
    const fresh = await tracks(); // plain vite keeps no groove, so the reload began a new one
    const ask = async (kind: string) => { await press(`document.querySelector(".add-track")`); await until("the question", `!!document.querySelector('.add-kind[data-kind="${kind}"]')`); };
    await ask("audio");
    await press(`document.querySelector('.add-kind[data-kind="audio"]')`);
    await until("the mic open on a new track", `fmdaw.state().tracks[fmdaw.state().selected].name === "Audio" && !!document.querySelector(".input-chip")`);
    const mic = await page<number>("fmdaw.state().selected");
    await ask("file");
    await page(`(() => { const i = document.querySelector(".add-panel input[type=file]"), d = new DataTransfer(); d.items.add(new File([tone()], "bell.wav", { type: "audio/wav" })); i.files = d.files; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await until("the file on a track", `!!fmdaw.state().tracks[fmdaw.state().selected].take`);
    const landed = await page<number>("fmdaw.state().selected");
    expect(landed).not.toBe(mic);
    expect([fresh[mic].notes, fresh[landed].notes]).toEqual([0, 0]); // neither went over the groove
  } finally { await tab.close(); }
});
