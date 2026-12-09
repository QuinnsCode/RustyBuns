// The pedal rack (#6663) in headless Chrome: on Q Amp, add a drive, bypass it and load a ready-made board with its own
// controls, and the 3D board under it has that chain; then from Qollab Studio the same board opens in a window over the
// room, and closing it takes the window away.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { riff } from "../src/circuit/riff.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the pages cold
useBrowser("--autoplay-policy=no-user-gesture-required");

type Rack = { preset: string; tiles: { id: string; on: boolean }[] };

test.skipIf(!hasChrome)("the rack changes Q Amp's board: add, bypass, a preset, and the 3D board has the same chain; Studio opens it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const click = (selector: string) => page(`(document.querySelector(${JSON.stringify(selector)}).click(), 1)`);
    const chain = () => page<[string, boolean][]>("qamp.rack().tiles.map((t) => [t.id, t.on])");
    await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
    await waitFor(tab, "Q Amp and its 3D board", "!!window.qamp && !!qamp.state().stage.pedals", 60_000);

    await click('.bar [aria-label^="Pedal rack"]');
    expect(await chain()).toEqual([["amp", true]]);
    await click(".rack-add");
    await click('.rack-choice[data-add="drive"]');
    expect(await chain()).toEqual([["drive", true], ["amp", true]]);
    expect(await page<string[]>("qamp.state().lit")).toEqual(["drive"]);
    await click('.rack-window [aria-label="Bypass Q Drive"]');
    expect(await chain()).toEqual([["drive", false], ["amp", true]]);
    expect(await page<string[]>("qamp.state().lit")).toEqual([]);

    await page(`(() => { const s = document.querySelector(".rack-presets"); s.value = "Ambient"; s.dispatchEvent(new Event("change")); })()`);
    expect(await chain()).toEqual([["comp", true], ["amp", true], ["bbd", true], ["tape", true], ["spring", true]]);
    // the 3D board has every tile in the preset's order, and the flat board's footswitches say what the rack says
    const { order, stage } = await page<{ order: string[]; stage: { pedals: string[] } }>("qamp.state()");
    expect(stage.pedals).toEqual(order.filter((id) => id !== "amp"));
    expect(stage.pedals[0]).toBe("comp");
    expect(await page<number>(`document.querySelectorAll(".floor .pedal.lit").length`)).toBe(4);

    // #7613: the preset cables only what it has on. A feedback loop box patched by hand after Q Squeeze, that pedal
    // off, then a drive added from the rack: the drive is spliced in at its board place (re-cabling put the tiles off
    // the chain back where a fresh board has them, drive before Q Squeeze) and plays, and the hand-made cables stay.
    await page(`(qamp.unplug("comp", "out"), qamp.plug(["comp", "out"], ["fbloop", "in"], "instrument"), qamp.plug(["fbloop", "out"], ["head", "in"], "instrument"), 1)`);
    await click('.rack-window [aria-label="Bypass Q Squeeze"]');
    await click(".rack-add");
    await click('.rack-choice[data-add="drive"]');
    expect(await chain()).toEqual([["drive", true], ["comp", false], ["amp", true], ["bbd", true], ["tape", true], ["spring", true]]);
    expect(await page<string[]>("qamp.state().slots.filter((s) => s.on).map((s) => s.id)")).toEqual(["drive", "amp", "bbd", "tape", "spring"]);
    expect(await page<string[]>(`qamp.state().patch.cables.map((c) => c.from.join(".") + ">" + c.to.join("."))`)).toEqual(expect.arrayContaining(["guitar.out>drive.in", "drive.out>comp.in", "comp.out>fbloop.in", "fbloop.out>head.in"]));

    // From Studio: the same board, in a window over the room.
    await load(chrome.cdp, tab, `${vite.url}jam.html?room=rack&studio=desert-gathering&quality=low`, 0);
    await waitFor(tab, "the room's rack command", `!!window.__commands?.list().some((c) => c.name === "studio_pedal_rack")`, 60_000);
    await page(`__commands.run("studio_pedal_rack")`);
    const inside = "document.getElementById('q-rack-window').contentWindow";
    await waitFor(tab, "the rack in its window", `!!${inside}.qamp?.rack().open`, 60_000);
    const there = await page<Rack>(`${inside}.qamp.rack()`);
    expect({ preset: there.preset, ids: there.tiles.map((t) => t.id) }).toEqual({ preset: "Ambient", ids: ["drive", "comp", "amp", "bbd", "tape", "spring"] });
    await page(`(${inside}.document.querySelector('.rack-window [aria-label^="Close the rack"]').click(), 1)`);
    await waitFor(tab, "the window gone", "!document.getElementById('q-rack-window')", 10_000);
  } finally { await tab.close(); }
});

// #7612: Q Boost's second knob, Tilt, on its rack face beside Gain. Turned there while the riff plays, the page's own
// pedal tile follows and the output leans: down, the lows over the highs; up, the highs.
test.skipIf(!hasChrome)("turn Q Boost's Tilt on the rack while the riff plays: the lows and highs trade places", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const click = (selector: string) => page(`(document.querySelector(${JSON.stringify(selector)}).click(), 1)`);
    // A fresh board: the test above leaves its Ambient preset (comp, chorus, tape echo, spring) in this browser.
    await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
    await page("(localStorage.clear(), 1)");
    await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
    await waitFor(tab, "Q Amp", "!!window.qamp && !!qamp.state().amp", 60_000);
    expect(await page<string[]>("qamp.rack().tiles.map((t) => t.id)")).toEqual(["amp"]);
    await page("qamp.start()");
    // Q Clean T with its tremolo off and its gain low: near enough linear that the tilt is what moves the balance
    await page(`(qamp.setAmp("clean"), __commands.run("rack_knob", { pedal: "amp", knob: "depth", value: 0 }), __commands.run("rack_knob", { pedal: "amp", knob: "gain", value: 2 }))`);
    await click('.bar [aria-label^="Pedal rack"]');
    await click(".rack-add");
    await click('.rack-choice[data-add="boost"]');
    expect(await page<string[]>("[...document.querySelectorAll('.rack-window .pedal.boost [role=slider]')].map((d) => d.getAttribute('aria-label'))")).toEqual(["Gain", "Tilt"]);

    const tilt = '.rack-window .pedal.boost [aria-label="Tilt"]';
    // One whole pass of the riff per reading, so every note is in each (balance waits for the turn to be heard first).
    const pass = Math.ceil((riff(48_000).length / 48_000) * 1000);
    const turn = async (key: "Home" | "End") => {
      await page(`document.querySelector(${JSON.stringify(tilt)}).dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, bubbles: true }))`);
      return page<number | null>(`qamp.balance(${pass})`);
    };
    const down = await turn("Home");
    expect(await page<string | null>(`document.querySelector('.floor .pedal.boost [aria-label="Tilt"]')?.getAttribute("aria-valuenow") ?? null`)).toBe("0.0");
    const up = await turn("End");
    expect(await page<string | null>(`document.querySelector('.floor .pedal.boost [aria-label="Tilt"]')?.getAttribute("aria-valuenow") ?? null`)).toBe("10.0");
    console.log(`  lows over highs: Tilt 0 ${down} dB, Tilt 10 ${up} dB`);
    expect((down ?? 0) - (up ?? 0)).toBeGreaterThan(6); // about 17 dB through Q Clean T, its tremolo off
  } finally { await tab.close(); }
});
