// The Book is the wrapper (#7210), through the running app: out on the walk, the cog pauses on a page of the Book, the
// field wheel under it opens the chart in the Book, Tab opens the line-up in the Book, and Tab again is back to play.
// Every one of them is written inside its page: mythicMasters.overflow() finds no title, line or picture past the paper,
// on a desk and on a phone. It reads the pages, never pixels, so the world plays undrawn (`draw=0`): drawn in software on
// CI it took this file from 165 s to 278 s once Chrome composited in software too (#8083).
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor, type Tab } from "./chrome-kit.ts";

setDefaultTimeout(420_000); // two sizes of the walk and four menus in headless Chrome

type Overflow = { pages: string[]; spills: { page: string; ink: string; text: string; side: string; by: number }[] };

/** Clicks the middle of `sel` as a finger or a mouse would. */
async function click(tab: Tab, sel: string) {
  const at = await tab.eval<{ x: number; y: number } | null>(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!at) throw new Error(`nothing to click at ${sel}`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
}

const SIZES = [{ name: "desk", w: 1440, h: 900, mobile: false }, { name: "phone", w: 390, h: 844, mobile: true }];

test.skipIf(!chromePath())("pause, the field chart and the line-up all open in the Book with no ink off the page, then back to play", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    for (const size of SIZES) {
      const tab = await openTab(chrome.cdp, size, size.mobile, true);
      await load(chrome.cdp, tab, `${vite.url.replace(/\/$/, "")}/?world=1&a=hodag&draw=0`, 2500);
      const STATE = "({ world: mythicMasters.world.state()?.region ?? null, open: mythicMasters.overflow().pages })";
      const sees = (what: string, expr: string) => waitFor(tab, `${size.name}: ${what}`, expr, 30_000, STATE);
      const ink = () => tab.eval<Overflow>("mythicMasters.overflow()");
      const tabKey = async () => { for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 }); };
      /** The page `id` is open, and once it has settled nothing on any open page is past its paper. */
      const onPage = async (what: string, id: string) => {
        await sees(what, `mythicMasters.overflow().pages.includes(${JSON.stringify(id)})`);
        // the leaf swings down and the ink soaks in, slowly on a CI runner: mid-turn the page and its masked lines sit
        // anywhere, so look until the page has landed with nothing off it, and fail on what the last look still found
        let o = await ink();
        for (const end = Date.now() + 45_000; o.spills.length && Date.now() < end; o = await ink()) await Bun.sleep(500);
        expect({ size: size.name, what, open: o.pages.includes(id), spills: o.spills }).toEqual({ size: size.name, what, open: true, spills: [] });
      };

      await sees("the walk", "!!mythicMasters.journey.state() && !document.querySelector('#worldHud')?.hidden");
      expect((await ink()).pages).toEqual([]); // walking, no page is open
      await tab.eval("mythicMasters.world.peace(true)"); // no wild one walks up and starts a fight while the Book is tested

      // pause: the cog over the walk opens Settings as a page of the Book
      await click(tab, ".controls-host .gc-cog");
      await onPage("the pause", "gc-card");
      await tab.eval("mythicMasters.settings(false)");
      await sees("the pause shut", "!mythicMasters.overflow().pages.length");

      // the line-up: Tab opens the Compendium at its line-up. Settings unpauses on its dialog's close event, a task
      // that can land after the look above on a slow runner, and a key while paused is dropped: press until one lands
      const JOURNAL = "mythicMasters.overflow().pages.includes('journal')";
      for (let i = 0; i < 10 && !(await tab.eval<boolean>(JOURNAL)); i++) { await tabKey(); for (let k = 0; k < 20 && !(await tab.eval<boolean>(JOURNAL)); k++) await Bun.sleep(150); }
      await onPage("the Journal", "journal");
      expect(await tab.eval<boolean>("!!document.querySelector('#journalBody .owed')")).toBe(true); // it opens on what you owe
      // every chapter keeps its ink on the paper, the ones new to the Book too
      for (const t of ["binding", "settings", "lineup"]) { await tab.eval(`mythicMasters.journey.tab('${t}')`); await onPage(`the ${t} chapter`, "journal"); }

      // the field chart is in the Book's last pages on a spread, a ribbon of it on a phone, laid down on its page
      if (size.w >= 960) { await tab.eval("mythicMasters.journey.tab('settings')"); await click(tab, "#journalBody [data-works=chart]"); } else await click(tab, ".controls-host .fc-open");
      await onPage("the field chart", "fchart paper");
      await tab.eval("mythicMasters.chart.close()");
      await sees("the chart shut", "!mythicMasters.overflow().pages.includes('fchart paper')");
      await sees("the keys back", "!document.querySelector('dialog[open]')");
      await tab.eval("mythicMasters.journey.tab('lineup')");
      expect(await tab.eval<boolean>("!!document.querySelector('#journalBody .lineup')")).toBe(true);

      // a bound beast's folio on the same leaf: its column is the paper's width, not its longest line's (#7814)
      await tab.eval("mythicMasters.journey.tab('bestiary'); mythicMasters.journey.folio('hodag')");
      await sees("the hodag's folio", "!!document.querySelector('#journalBody .folio')");
      await onPage("the hodag's folio", "journal");

      // the leaf falls on a page that is still the one you were reading: the new chapter used to show there, writing
      // itself, while the leaf was in the air. And what the leaf brought is not written a second time once it lands.
      if (size.w >= 960) {
        const turn = await tab.eval<{ was: string; under: string; wet: number }>(`(() => {
          const head = (el) => el?.querySelector("#runningHead, .rh.chapter")?.textContent ?? "";
          const tome = document.querySelector("#journal .tome"), was = head(tome);
          document.querySelector("#journalTabs [data-tab=regions]").click();
          const box = tome.getBoundingClientRect(), half = box.left + box.width / 2;
          const wet = [...document.querySelectorAll("#journalBody .ink")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.left + r.width / 2 < half; }).length;
          return { was, under: head(document.querySelector("#journal .turning.under:not(.any)")), wet };
        })()`);
        expect(turn).toEqual({ was: "Bestiary", under: "Bestiary", wet: 0 });
        await sees("the leaf down", "!document.querySelector('#journal .turning')");
      }

      // shut mid-turn: a chapter's leaf is still swinging when the book closes, and the page that turns away carries
      // none of it (#7920: its frozen strips hung on the closing sheet as fifteen more tomes)
      const stuck = await tab.eval<number>("document.querySelector('#journalTabs [data-tab=lineup]').click(); mythicMasters.journey.journal(false); document.querySelectorAll('.turning-page .turning').length");
      expect({ size: size.name, stuck }).toEqual({ size: size.name, stuck: 0 });
      // the book opens on its spine: the cover turns, the leaf under it lies still. The whole spread used to swing in as
      // one stiff sheet hinged on its left edge, so on any frame of that the open book was narrower than it is.
      const opened = await tab.eval<{ covers: number; narrowed: number }>(`(async () => {
        mythicMasters.journey.journal(true);
        const tome = document.querySelector("#journal .tome"), cover = () => document.querySelectorAll("#journal > .book-cover").length, covers = cover();
        let narrowed = 0;
        for (const end = performance.now() + 20000; performance.now() < end; await new Promise(requestAnimationFrame)) {
          narrowed = Math.max(narrowed, Math.round(tome.offsetWidth - tome.getBoundingClientRect().width));
          if (!cover()) break;
        }
        return { covers, narrowed };
      })()`);
      expect({ size: size.name, ...opened }).toEqual({ size: size.name, covers: 1, narrowed: 0 });
      await sees("the book again", JOURNAL);

      // back to play: Tab closes the Book on the walk
      await tabKey();
      await sees("back to play", "!mythicMasters.overflow().pages.length && !document.querySelector('#worldHud')?.hidden");
      await tab.close();
    }
  } finally {
    chrome.stop(); vite.stop();
  }
});
