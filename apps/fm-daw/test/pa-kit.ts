// What the PA's page journeys share (pa-*.test.ts): /rooms.html open in headless Chrome over CDP (scripts/chrome.ts).
// One journey a file, so CI's lanes can run them side by side (#6639).
import { test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

export type Tab = Awaited<ReturnType<typeof openTab>>;
export const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 30_000, 50);
export type Pa = { stacks: { at: [number, number]; yaw: number }[]; coverage: { mean: number; even: number } | null; power: { ok: boolean; why: string[]; generator: string; racks: number } | null };

/** The file's one journey, on a fresh tab that has the rooms page up. The journeys read the coverage map's numbers
 *  (qrooms.level, delay), never pixels, so WebGL's draws do nothing (browser-kit's noDraws). */
export function paJourney(name: string, walk: (tab: Tab) => Promise<void>) {
  useBrowser();
  test.skipIf(!hasChrome)(name, async () => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
    try {
      await noDraws(tab);
      await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
      await until(tab, "!!window.qrooms");
      await walk(tab);
    } finally { await tab.close(); }
  });
}
