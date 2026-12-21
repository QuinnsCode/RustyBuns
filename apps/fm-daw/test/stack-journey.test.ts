// QDAW's Stack panel in headless Chrome over CDP, with real audio: an effect, an amp and more go on a track from the
// panel's own + menus, they play in that order, one is moved, switched off and taken off, the machine meter reads the
// amps, and undo puts the last one back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: boots Chrome on the desk and loads the amp's audio thread
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

interface Track { stack: { id: string; name: string; on: boolean; error: string | null }[]; joined: string[] }

test.skipIf(!hasChrome)("stack an effect, an amp, an effect and an amp on a track from the panel, move one, switch one off, take one off, undo", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000);
    const track = () => page<Track>("fmdaw.state().tracks[fmdaw.state().selected]");
    const names = async () => (await track()).stack.map((d) => d.name);
    await until("the desk", "!!window.fmdaw");
    await page("fmdaw.start()");
    await until("the sound", `fmdaw.state().audio === "running" && !document.querySelector(".gate")`);
    await page(`[...document.querySelectorAll(".panel-devs button")].find((b) => b.textContent === "Stack").click()`);
    await until("the stack, its menus filled", `document.querySelector(".stack-add select")?.options.length > 5`);

    // each from the + in the last gap, as a person picks it
    const add = async (gap: number, value: string, count: number) => {
      await page(`(() => { const s = document.querySelectorAll(".stack-add select")[${gap}]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, ${JSON.stringify(value)}); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      await until(`${value} on the track and playing`, `(() => { const t = fmdaw.state().tracks[fmdaw.state().selected]; return t.stack.length === ${count} && t.joined.length === ${count}; })()`);
    };
    await add(0, "web|builtin:gain", 1);
    await add(1, "amp|lead", 2);
    await add(2, "web|builtin:gain", 3);
    await add(3, "amp|clean", 4);
    expect(await names()).toEqual(["Gain (web)", "lead", "Gain (web)", "clean"]);
    let t = await track();
    expect(t.joined).toEqual(t.stack.map((d) => d.id));                       // what sounds is what's shown, in that order
    expect(await page<string[]>(`[...document.querySelectorAll(".stack-name em")].map((e) => e.textContent)`)).toEqual(["Pre", "Post", "Post"]);
    await until("the meter reading the amps", `fmdaw.load().load > 0 && /\\d+%/.test(document.querySelector(".stack-load").textContent)`);

    const press = (card: number, label: string) => page(`document.querySelectorAll(".stack-card")[${card}].querySelector('[aria-label^="${label}"]').click()`);
    await press(3, "Move QAmps earlier");
    await until("the clean amp third", `fmdaw.state().tracks[fmdaw.state().selected].stack[2].name === "clean"`);
    await press(1, "QAmps on");
    await until("the lead amp passed by", `fmdaw.state().tracks[fmdaw.state().selected].joined.length === 3`);
    t = await track();
    expect(t.joined).toEqual(t.stack.filter((d) => d.on).map((d) => d.id));
    await press(0, "Take Gain (web) off");
    await until("three left", `document.querySelectorAll(".stack-card").length === 3`);
    // the first device that's on is now an amp, so the audio thread plays it and only the last effect is the page's
    await until("the page playing the rest", `fmdaw.state().tracks[fmdaw.state().selected].joined.length === 1`);
    await page(`document.querySelector('[aria-label="Undo"]').click()`);
    await until("it's back, first and playing", `(() => { const t = fmdaw.state().tracks[fmdaw.state().selected]; return t.stack.length === 4 && t.joined.length === 3 && t.joined[0] === t.stack[0].id; })()`);
  } finally { await tab.close(); }
});
