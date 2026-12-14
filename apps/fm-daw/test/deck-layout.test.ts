// The QDJs deck as a control surface (src/dj/surface.ts, #7380): a DJ opens Edit layout on deck A, drags PLAY across the
// deck, closes it, reloads, and PLAY is where they put it (on deck B too: both share one layout) and still plays. Then
// the guard: a layout of the wrong shape is the owner's default, never a broken deck.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor, warmPage } from "./browser-kit.ts";
import { DEFAULT_DECK_LAYOUT, deckLayoutOf } from "../src/dj/surface.ts";

setDefaultTimeout(30_000); // the decks page twice, as test/dj-midi-page.test.ts opens it
useBrowser("--autoplay-policy=no-user-gesture-required");
warmPage("decks.html", "!!window.qdecks");

type Box = { x: number; y: number; w: number; h: number };

test.skipIf(!hasChrome)("move PLAY in Edit layout, reload: it stays where it was put, on both decks, and still plays", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 900 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  // each wait gets its own short limit, well under the test's 30 s, so a stall fails naming its step instead of eating
  // the whole budget (#7504: load waits 60 s and waitFor 30 s by default, so one slow step timed the test out unnamed)
  const STEP = 10_000; // vite compiled the page before the test (warmPage)
  const until = (what: string, expr: string, ms = STEP) => waitFor(tab, what, expr, ms);
  const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const box = (sel: string) => page<Box>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
  // a press on the button's own face, not its icon: PLAY's draw writes a fresh icon each frame, and a press that goes
  // down on one icon and up on the next is no click (#8079)
  const spot = (sel: string) => page<[number, number]>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}), b = e.getBoundingClientRect(); for (const fx of [0.5, 0.15, 0.85]) for (const fy of [0.15, 0.5, 0.85]) { const x = b.x + b.width * fx, y = b.y + b.height * fy; if (document.elementFromPoint(x, y) === e) return [x, y]; } return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const click = async (sel: string) => { const [x, y] = await spot(sel); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); };
  const open = async () => {
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, STEP);
    await until("the decks", "!!window.qdecks");
    await page("qdecks.start()");
    await until("the demo tracks on", "qdecks.state().decks.every((d) => d.name)");
  };

  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, STEP);
  await page("localStorage.removeItem('qdj.deck-layout')");
  await open();
  const was = await box(".dj-a .dj-play");

  // Edit layout: PLAY's grip takes the press (the deck doesn't play), and the drag moves it 120 px right, 80 up
  await click(".dj-a .dj-edit");
  expect(await page<boolean>("qdecks.editLayout(0)")).toBe(true);
  const at = { x: was.x + was.w / 2, y: was.y + was.h / 2 };
  await mouse("mousePressed", at.x, at.y);
  for (let i = 1; i <= 8; i++) await mouse("mouseMoved", at.x + 15 * i, at.y - 10 * i);
  await mouse("mouseReleased", at.x + 120, at.y - 80);
  expect(await page<boolean>("qdecks.state().decks[0].playing")).toBe(false);
  await click(".dj-a .dj-edit");
  expect(await page<boolean>("qdecks.editLayout(0)")).toBe(false);

  // after a reload it's still there, deck B's PLAY moved the same way, and a press plays deck A
  await open();
  const now = await box(".dj-a .dj-play");
  expect(now.x - was.x).toBeCloseTo(120, -1);
  expect(now.y - was.y).toBeCloseTo(-80, -1);
  const def = DEFAULT_DECK_LAYOUT.find((s) => s.signal === "play")!;
  const b = (await page<{ signal: string; x: number; y: number }[]>("qdecks.layout()")).find((s) => s.signal === "play")!;
  expect(b.x).toBeGreaterThan(def.x + 100);
  const bPlay = await box(".dj-b .dj-play"), bDeck = await box(".dj-b .dj-face"), aDeck = await box(".dj-a .dj-face");
  expect(bPlay.x - bDeck.x).toBeCloseTo(now.x - aDeck.x, 0);
  await click(".dj-a .dj-play");
  await until("deck A playing", "qdecks.state().decks[0].playing");
});

test("a layout of the wrong shape reads as the owner's default; a signal twice keeps the first", () => {
  expect(deckLayoutOf({ signal: "play" })).toEqual(DEFAULT_DECK_LAYOUT);
  expect(deckLayoutOf([{ signal: "laser", x: 0, y: 0, w: 20, h: 20 }])).toEqual(DEFAULT_DECK_LAYOUT);
  expect(deckLayoutOf([{ signal: "play", x: 0, y: 0, w: 2, h: 20 }])).toEqual(DEFAULT_DECK_LAYOUT);
  expect(deckLayoutOf([{ signal: "play", x: 1, y: 2, w: 30, h: 30 }, { signal: "play", x: 9, y: 9, w: 30, h: 30 }])).toEqual([{ signal: "play", x: 1, y: 2, w: 30, h: 30 }]);
});
