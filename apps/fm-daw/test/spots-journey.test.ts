// The gear room's spots (src/room/spots.ts) in headless Chrome: you land at the computer with one thing to do, not on a
// list; a tab takes the view to another spot; the next visit lands there; Plug in stands you at the amp, free to walk;
// and Practice there walks into a room at a venue. State, not pictures, so WebGL draws nothing.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the gear room is a 3D scene, built on CI's runners
useBrowser();

type Spot = { at: string; card: boolean; flying: boolean; view: { at: number[]; yaw: number } };

// with Reduce Motion on (GitHub's Macs) the view cuts to a spot instead of gliding there
test.skipIf(!hasChrome).each(["no-preference", "reduce"])("you land at a spot with one button, go to another, and come back to it (motion: %s)", async (motion) => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: motion }] });
  await noDraws(tab);
  // a first visit: the spot the other case left kept is cleared once, on this tab's first page
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `if (!sessionStorage.getItem("fresh")) { localStorage.clear(); sessionStorage.setItem("fresh", "1"); } localStorage.setItem("qollab-studio:quality", "low")` });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 60_000, undefined, 100);
  const words = () => page<string[]>(`[...document.querySelectorAll("#menu h1, #menu #play")].map((e) => e.textContent.trim())`);
  await load(chrome.cdp, tab, `${vite.url}studio.html`, 0);
  await until("the computer", `!!window.qstudio?.spot && !!qstudio.spot().view`);
  expect(await words()).toEqual(["The computer", "Sit down"]);
  expect(await page<string>(`document.querySelector("#play").getAttribute("href")`)).toBe("/desk");
  expect(await page<number>(`document.querySelectorAll("#menu [data-lesson]").length`)).toBe(0);
  const desk = await page<Spot>("qstudio.spot()");

  // no frame has run since the click, so the view isn't there yet, glide or cut, and the page must not say it is
  expect(await page<boolean>(`(document.querySelector('#menu [data-spot="design"]').click(), qstudio.spot().flying)`)).toBe(true);
  await until("the view at the CAD bench", `qstudio.spot().at === "design" && !qstudio.spot().flying`);
  expect(await words()).toEqual(["The CAD bench", "Open the bench"]);
  const bench = await page<Spot>("qstudio.spot()");
  expect(Math.hypot(bench.view.at[0]! - desk.view.at[0]!, bench.view.at[2]! - desk.view.at[2]!)).toBeGreaterThan(3);

  await load(chrome.cdp, tab, `${vite.url}studio.html`, 0);
  await until("back at the bench", `window.qstudio?.spot?.().at === "design"`);
  await page(`document.querySelector('#menu [data-spot="gear"]').click()`);
  await page(`document.querySelector("#play").click()`);
  const you = await page<{ phase: string; you: { x: number; z: number } }>("qstudio.state()");
  expect(you.phase).toBe("play");
  expect(you.you.z).toBeLessThan(-1); // at the rack, not back at the door
  await page("qstudio.walkTo(-0.4, -1.4)");
  expect(await page<number>("qstudio.state().you.x")).toBeLessThan(-0.3); // nothing holds you there

  await load(chrome.cdp, tab, `${vite.url}studio.html?spot=show`, 0);
  await until("the loading door", `window.qstudio?.spot?.().at === "show"`);
  await page(`document.querySelector("#menu .also").click()`);
  await until("a room at the venue", `location.pathname === "/jam.html" && new URLSearchParams(location.search).get("studio") === "desert-gathering" && !!window.qjam`);
});
