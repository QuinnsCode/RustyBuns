// QPedals and QAmps in headless Chrome over CDP, with real audio and a real mouse: a pedalboard into an amp from the
// Stack, a pedal dragged, a cable run past one and pulled, a footswitch, a pedal added; the amp's mic slid and the board
// inside it opened; the board saved and put on again; and all of it one undo at a time.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: boots Chrome on the desk and loads the amp's audio thread
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

interface Spot { x: number; y: number }

test.skipIf(!hasChrome)("build a pedalboard into an amp, move and cable it by hand, mic the amp, save the board and use it again", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk?stack=1`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000);
    const press = (sel: string, text = "") => page(`[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)})).click()`);
    const mid = (sel: string) => page<Spot>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const mouse = (type: string, p: Spot) => tab.call("Input.dispatchMouseEvent", { type, ...p, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const drag = async (a: Spot, b: Spot) => { await mouse("mousePressed", a); await mouse("mouseMoved", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse("mouseMoved", b); await mouse("mouseReleased", b); };
    const click = async (p: Spot) => { await mouse("mousePressed", p); await mouse("mouseReleased", p); };
    const heard = () => page<string>("fmdaw.rig(fmdaw.state().selected)");
    const reads = (what: string, want: string) => until(`${what}: ${want}`, `fmdaw.rig(fmdaw.state().selected) === ${JSON.stringify(want)}`);
    const jack = (id: string, out: boolean) => mid(`.q-board [data-jack="${id}"][data-out="${out}"] .q-jack-ring`);

    await until("the desk", "!!window.fmdaw");
    await page("fmdaw.start()");
    await until("the sound, on the Stack", `fmdaw.state().audio === "running" && !document.querySelector(".gate") && !!document.querySelector(".stack")`);
    await press(".stack button", "Add a pedalboard and an amp");
    await reads("a board into an amp with its echoes inside", "comp drive phase amp tape spring");

    await press(".stack-card .stack-name", "QPedals");
    await until("the board's window", `document.querySelectorAll(".q-board [data-pedal]").length === 3`);
    const [comp = "", drive = "", phase = ""] = await page<string[]>(`[...document.querySelectorAll(".q-board [data-pedal]")].map((g) => g.dataset.pedal)`);
    const ped = `.q-board [data-pedal="${drive}"]`, was = await mid(`${ped} .q-box`);
    await drag({ x: was.x, y: was.y - 60 }, { x: was.x - 40, y: was.y - 20 });
    const now = await mid(`${ped} .q-box`);
    expect([Math.round(now.x - was.x), Math.round(now.y - was.y)].map((v) => Math.abs(v) > 20)).toEqual([true, true]);
    expect(await heard()).toBe("comp drive phase amp tape spring");           // moving a pedal moves no cable

    await drag(await jack(comp, true), await jack(phase, false));             // straight past the drive
    await reads("the drive skipped", "comp phase amp tape spring");
    await press(".q-case button", "Fuzz");
    await reads("a fuzz last on the board", "comp phase fuzz amp tape spring");
    await click(await mid(`.q-board [data-pedal="${comp}"] [data-foot]`));
    await reads("the compressor off at its footswitch", "phase fuzz amp tape spring");
    await page(`document.querySelector('.q-board .q-wire[data-from="in"]').dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
    await reads("its first cable out: the board passed by", "amp tape spring");
    expect(await page<string>(`document.querySelector(".q-pedals [role=status]").textContent`)).toContain("Cable out");
    await press(".dev-win header button", "Undo");
    await reads("the cable back", "phase fuzz amp tape spring");
    await press(".dev-win header button", "Save");
    await until("saved", `/Saved as Dirt/.test(document.querySelector(".dev-win header").textContent)`);
    await press(".dev-win header button", "Close");

    await press(".stack-card .stack-name", "QAmps");
    await until("the amp's window", `!!document.querySelector(".q-stage [data-mic]")`);
    const mic = await mid(".q-mic-head");
    await drag(mic, { x: mic.x + 40, y: mic.y });
    await until("the mic nearer the edge", `Number(document.querySelector('.dev-win input[aria-label="Mic"]').value) > 45`);
    await press("[data-inner] .stack-name");
    await until("the board inside it", `document.querySelector(".dev-win").getAttribute("aria-label").startsWith("QPedals, inside QAmps") && document.querySelectorAll(".q-board [data-pedal]").length === 2`);
    await click(await mid(".q-board [data-pedal] [data-foot]"));
    await reads("its tape off", "phase fuzz amp spring");
    await press(".dev-win header button", "Close");
    await until("back on the amp", `!!document.querySelector(".q-stage")`);
    await press(".dev-win header button", "Close");

    // the saved board, after the amp: a rig of its own in the page
    await page(`(() => { const s = [...document.querySelectorAll(".stack-add select")].at(-1), o = [...s.options].find((x) => x.textContent === "Dirt"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, o.value); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await reads("the saved board after the amp", "phase fuzz amp spring | phase fuzz");
    await until("playing", `fmdaw.state().tracks[fmdaw.state().selected].joined.length === 1 && fmdaw.load().load > 0`);
    // a studio effect goes on in one press, and plays
    await page(`(() => { const s = [...document.querySelectorAll(".stack-add select")].at(-1); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "studio|exciter"); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await reads("the exciter last", "phase fuzz amp spring | phase fuzz exciter");
  } finally { await tab.close(); }
});
