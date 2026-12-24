// #8296 in headless Chrome over CDP, with real audio, one journey each: the board on Q Amp's bench goes on a pedalboard and
// is heard; a web plugin goes inside an amp, plays there, and a bounce with it there matches one without; and a pedalboard
// saved signed in is on the Green Room's shelf and goes from there onto a track. The account is played by the page's own
// fetch, as in back-to-journey.test.ts.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, type Tab } from "../../../scripts/chrome.ts";
import benchDrive from "../circuits/bench-drive.circuit.json";
import { DOOR } from "../src/paths.ts";
import { BENCH_KEY } from "../src/visits.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: boots Chrome on the desk, loads the amp's audio thread, and bounces an amp twice
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

const STACK = "desk?stack=1";
function hands(tab: Tab) {
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000);
  const press = (sel: string, text = "") => page(`[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)})).click()`);
  const reads = (what: string, want: string) => until(`${what}: ${want}`, `fmdaw.rig(fmdaw.state().selected) === ${JSON.stringify(want)}`);
  const desk = async (path = STACK) => {
    await load(chrome.cdp, tab, `${vite.url}${path}`, 0);
    await until("the desk", "!!window.fmdaw");
    await page("fmdaw.start()");
    await until("the sound, on the Stack", `fmdaw.state().audio === "running" && !document.querySelector(".gate") && !!document.querySelector(".stack")`);
  };
  const mix = () => page<{ l: number; missed: string[] }>("fmdaw.mix(fmdaw.state().selected, 1)");
  return { page, until, press, reads, desk, mix };
}

test.skipIf(!hasChrome)("the board on your bench goes on a pedalboard, its knobs as you left them, and is heard", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }), { page, until, press, reads, desk, mix } = hands(tab);
  await desk();
  await page(`localStorage.setItem(${JSON.stringify(BENCH_KEY)}, ${JSON.stringify(JSON.stringify({ name: "My drive", board: benchDrive, knobs: { DRIVE: 9, LEVEL: 10 } }))})`);
  await press(".stack button", "Add a pedalboard and an amp");
  await reads("the starter", "comp drive phase amp tape spring");
  const before = await mix();
  await press(".stack-card .stack-name", "QPedals");
  await until("your circuit offered", `!!document.querySelector("[data-own]")`);
  await press("[data-own]");
  await reads("your circuit last on the board", "comp drive phase bench amp tape spring");
  expect(await page<string[]>(`[...document.querySelectorAll(".q-under .fader")].map((f) => f.textContent)`)).toEqual(["DRIVE9.0", "LEVEL10.0"]);
  const after = await mix();
  expect(after.missed).toEqual([]);
  expect(Math.abs(after.l / before.l - 1)).toBeGreaterThan(0.02);
});

test.skipIf(!hasChrome)("a web plugin goes inside an amp, plays there with sliders of its own, and a bounce matches the amp without it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }), { page, until, press, reads, desk, mix } = hands(tab);
  await desk();
  await press(".stack button", "Add a pedalboard and an amp");
  await reads("the starter", "comp drive phase amp tape spring");
  const whole = await mix();
  await press(".stack-card .stack-name", "QAmps");
  await until("the amp's window", `!!document.querySelector("[data-add-web]")`);
  await press("[data-add-web]", "Gain");
  await reads("the plugin after the echoes, before the power tubes", "comp drive phase amp tape spring | Gain (web) | power");
  await until("all three playing", `fmdaw.state().tracks[fmdaw.state().selected].joined.length === 3 && fmdaw.load().load > 0`);
  await until("its slider in the amp's window", `!!document.querySelector(".q-inner .stack-knobs input[type=range]")`);
  const cut = await mix();
  expect(cut.missed).toEqual([]);
  expect(whole.l).toBeGreaterThan(0.001);
  expect(cut.l / whole.l).toBeCloseTo(1, 1);
  // its slider down: the power tubes get less, so the bounce is quieter
  await page(`(() => { const s = document.querySelector(".q-inner .stack-knobs input[type=range]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(s, s.min); s.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await until("the turn kept in the amp", `fmdaw.state().tracks[fmdaw.state().selected].stack.length === 2 && document.querySelector(".q-inner .stack-knobs input[type=range]").value === document.querySelector(".q-inner .stack-knobs input[type=range]").min`);
  expect((await mix()).l).toBeLessThan(whole.l / 2);
});

// a token the page reads as fresh for a day, so both pages ask the account
const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); 1`;
const ACCOUNT = `(() => {
  const real = window.fetch.bind(window), key = "test:setups";
  window.fetch = (input, init) => {
    const url = new URL(String(input instanceof Request ? input.url : input), location.href);
    if (url.pathname !== "/setups") return real(input, init);
    let list = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (init?.method === "PUT") { const item = JSON.parse(init.body); list = [...list.filter((x) => x.id !== item.id), item]; }
    if (init?.method === "DELETE") list = list.filter((x) => x.id !== url.searchParams.get("id"));
    localStorage.setItem(key, JSON.stringify(list));
    return Promise.resolve(Response.json(list));
  };
})();`;

test.skipIf(!hasChrome)("a pedalboard saved signed in is on the Green Room's shelf, goes from there onto a track, and can be forgotten", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }), { page, until, press, reads, desk } = hands(tab);
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: ACCOUNT });
  await load(chrome.cdp, tab, `${vite.url}${STACK}`, 0);
  await tab.eval(SIGN_IN);
  await desk();
  await press(".stack button", "Add a pedalboard and an amp");
  await press(".stack-card .stack-name", "QPedals");
  await until("the board's window", `!!document.querySelector(".dev-win .q-board")`);
  await press(".dev-win header button", "Save");
  await until("saved to the account", `/Saved as Dirt, on your account/.test(document.querySelector(".dev-win header").textContent)`);

  // another computer: nothing of the desk's kept there, only the account
  await tab.eval(`(() => { const a = localStorage.getItem("test:setups"); localStorage.clear(); localStorage.setItem("test:setups", a); return 1; })()`);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  const link = `[...document.querySelectorAll('.gr-shelves a')].find((a) => a.getAttribute("href")?.includes("setup=pedals-"))`;
  await waitFor(tab, "Dirt on the shelf", `!!(${link}) && (${link}).textContent.includes("Dirt")`, 60_000);
  const href = await page<string>(`(${link}).getAttribute("href")`);

  await tab.eval(SIGN_IN);
  await desk(href.slice(1));
  await until("it's offered", `!!document.querySelector("[data-asked]")`);
  expect(await page<string>("location.search")).not.toContain("setup=");       // a reload doesn't offer it again
  await press("[data-asked]");
  await reads("on the track", "comp drive phase");
  await press(".dev-win header button", "Forget saved");
  await until("off the account", `localStorage.getItem("test:setups") === "[]" && !/Forget saved/.test(document.querySelector(".dev-win header").textContent)`);
});
