// The Book's markers through the running app (src/markers.ts): eight things shoved in at its side, one to a chapter. Each
// shows on the screen and can be pressed, none covers another, and one goes over to the left once you are past it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(150_000); // slow: vite serves the game cold, then the world loads in headless Chrome at two sizes

type Seen = { tab: string; side: "left" | "right"; mid: number; hit: boolean };
test.skipIf(!chromePath())("eight markers down the side of the Book, all in reach, and the ones behind you on the left", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    await Promise.all(([[1280, 720, false], [390, 844, true]] as const).map(async ([w, h, phone]) => {
      const tab = await openTab(chrome.cdp, { w, h }, phone, true);
      await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
      await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
      await tab.eval("mythicMasters.director.cut(), mythicMasters.journey.journal(true)");
      const flat = "!document.querySelector('#journal > .book-cover, #journal .turning') && [...document.querySelectorAll('#journal .paper')].every((p) => p.getAnimations().every((a) => a.playState === 'finished'))";
      await waitFor(tab, "the book to lie open", flat, 30_000);
      const see = () => tab.eval<Seen[]>(`[...document.querySelectorAll('#journalTabs .marker')].map((b) => {
        const r = b.getBoundingClientRect(), l = Math.max(0, r.left), x = ${phone} ? (l + Math.min(innerWidth, r.right)) / 2 : r.left > innerWidth / 2 ? r.right - 30 : r.left + 30, y = r.top + r.height / 2;
        return { tab: b.dataset.tab, side: r.left > innerWidth / 2 ? "right" : "left", mid: Math.round(y), hit: document.elementFromPoint(x, y)?.closest('.marker') === b && y < innerHeight };
      })`);
      const front = await see();
      expect({ w, n: front.length, out: front.filter((s) => !s.hit).map((s) => s.tab) }).toEqual({ w, n: 8, out: [] });
      for (let i = 1; i < front.length; i++) expect(front[i]!.mid - front[i - 1]!.mid).toBeGreaterThan(40);
      await tab.eval("document.querySelector('#journalTabs [data-tab=binding]').click()");
      await waitFor(tab, "the Binding chapter", `document.querySelector('#runningHead').textContent === 'Binding' && ${flat}`, 30_000);
      const mid = await see();
      expect(mid.filter((s) => s.side === "left").map((s) => s.tab)).toEqual(phone ? [] : ["journal", "lineup", "bestiary", "binding"]);
      expect(await tab.eval<unknown[]>("mythicMasters.overflow().spills")).toEqual([]);
    }));
  } finally { chrome.stop(); vite.stop(); }
});
