// A night on tour, end to end in the running page (headless Chrome over CDP, scripts/chrome.ts), with the keys a player
// presses: a new tour is booked at the first gig, Enter opens the doors and settles the night into the tour, L strikes,
// the load-out runs past curfew, T shuts the truck and the venue's fine comes off the night's pay, and the night ends at
// home base. Then the rungs whose Enter used to score the venue and never settle the night (the festival and the
// amphitheatre) each settle one too. Any page error or console.error fails it.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { newTour } from "../src/tour.ts";

setDefaultTimeout(240_000); // slow: Vite bundles the page cold, then three of the tour's venues load in software WebGL

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Tour = { cash: number; booked: string; nights: number; settled: boolean };
type Saved = { cash: number; nights: { level: string; pay: number; fine: number }[] };

/** A tab in its own browser context; `booked` seeds a saved tour before the page's scripts run, so the venue loads once. */
async function open(booked?: string) {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 640 }, false, true);
  if (booked) {
    const save = JSON.stringify(JSON.stringify({ ...newTour(), booked }));
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.getItem("load-in.tour") || localStorage.setItem("load-in.tour", ${save})` });
  }
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const go = async (path = "/") => {
    await load(chrome.cdp, tab, new URL(path, vite.url).href, 0);
    await waitFor(tab, "the game's handle", "!!window.loadIn", 60_000);
  };
  /** A key as the keyboard sends it, not a call into the game. */
  const press = async (code: string, key = code.replace(/^Key/, "").toLowerCase()) => {
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: code === "Enter" ? 13 : key.toUpperCase().charCodeAt(0) });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", code, key });
  };
  const tour = () => page<Tour>("loadIn.state().tour");
  const saved = () => page<Saved>(`JSON.parse(localStorage.getItem("load-in.tour"))`);
  const errors = () => tab.noise.filter((n) => !n.startsWith("HTTP 404"));
  return { tab, page, go, press, tour, saved, errors };
}

test("a night on tour: doors from the keyboard settle it, the strike runs late, and the truck's fine comes off the pay", async () => {
  const p = await open();
  await p.go();
  expect(await p.tour()).toMatchObject({ booked: "first-gig", nights: 0, cash: 100, settled: false });
  await p.page("loadIn.start()");

  // Enter at the first gig: the doors open on the gig's own score and the night goes into the tour.
  await p.press("Enter", "Enter");
  const night = await p.tour();
  expect(night).toMatchObject({ nights: 1, settled: true });
  // The night isn't over at doors: still playing, and the line under the crosshair says what's next.
  expect(await p.page("loadIn.state().phase")).toBe("play");
  await waitFor(p.tab, "the strike named under the crosshair", `loadIn.state().prompt.includes("L strikes the rig")`, 5_000);

  // L, and the load-out drags on to twenty minutes, past the curfew (six, stretched on Crew) and its grace; then T at the truck.
  await p.press("KeyL");
  await p.page("loadIn.wait(1200)");
  const late = await p.page<{ fine: number; late: number }>("loadIn.state().strike.curfew");
  expect(late.fine).toBeGreaterThan(0);
  await p.press("KeyT");
  const after = await p.tour();
  expect(after.cash).toBe(night.cash - late.fine);
  const s = await p.saved();
  expect(s.cash).toBe(after.cash);
  expect(s.nights.at(-1)).toMatchObject({ level: "first-gig", fine: late.fine });

  // The night ends at home base, and its last line names the fine.
  await waitFor(p.tab, "home base after the truck shuts", `loadIn.state().phase === "menu"`, 10_000);
  expect(await p.page<string>(`document.querySelector("details.home").textContent`)).toContain(`$${late.fine} fine`);
  expect(p.errors()).toEqual([]);
  await p.tab.close();
});

// One venue a test, each in its own tab closed after: a tab left open keeps rendering in software WebGL and slows the next.
test.each(["festival", "amphitheatre"])("the %s settles its night from Enter too", async (booked) => {
  const p = await open(booked);
  await p.go();
  expect(await p.tour()).toMatchObject({ booked, nights: 0 });
  await p.page("loadIn.start()");
  await p.press("Enter", "Enter");
  expect(await p.tour()).toMatchObject({ nights: 1, settled: true });
  expect((await p.saved()).nights.at(-1)?.level).toBe(booked);
  expect(p.errors()).toEqual([]);
  await p.tab.close();
});
