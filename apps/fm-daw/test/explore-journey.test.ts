// An Explore lesson (#7361), walked in headless Chrome over CDP at phone width: on the door's Learn board the "What's
// inside a part" Explore card lists its five lessons under an "Explore" heading in their own order, the first opens on
// the lesson page (toy, steps, Try it, real version: no maths, no problem set), its toy plays (switch the wire off and
// the flow stops), and "Want the real version?" opens the electron lesson.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: three page loads on CI
useBrowser();

test.skipIf(!hasChrome)("open an Explore lesson from the Learn board, play its toy, and follow it to the real version", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 760 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:lessons-done"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    await until("the Explore card", `!!document.querySelector('.lb-path[data-path="explore-physics"]:not(.soon)')`);
    const card = await page<{ heading: string; ids: string[] }>(`(() => {
      const d = document.querySelector('.lb-path[data-path="explore-physics"]'); d.open = true;
      return { heading: d.querySelector("h4").textContent, ids: [...d.querySelectorAll("a[data-lesson]")].map((a) => a.dataset.lesson) };
    })()`);
    expect(card.heading).toBe("Explore");
    expect(card.ids).toEqual(["explore-electricity", "explore-conductors", "explore-silicon", "explore-diode", "explore-squash"]);

    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=explore-electricity`, 0);
    await until("the Explore lesson", "!!window.qlearn && window.qlearn.state().lesson === 'explore-electricity'");
    const s = await page<{ level: string; parts: string[] }>("qlearn.state()");
    expect(s.level).toBe("explore");
    expect(s.parts).toEqual(["toy", "steps", "try", "real"]);
    // the toy: switch the loop off and the flow stops
    const toy = `document.querySelector('.lc-big[data-figure-id="toy-wire"]')`;
    await until("the toy", `${toy}.dataset.figure === "on"`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("medium");
    await page(`${toy}.querySelector('.lf-seg button[data-id="0"]').click()`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("none: the loop has a gap");
    // nothing wider than the phone
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);

    const href = await page<string>(`document.querySelector(".lc-real a[data-real]").getAttribute("href")`);
    expect(href).toBe("/learn.html?lesson=electron");
    await load(chrome.cdp, tab, `${vite.url}${href.slice(1)}`, 0);
    await until("the real version", "!!window.qlearn && window.qlearn.state().lesson === 'electron'");
    expect((await page<{ level: string }>("qlearn.state()")).level).toBe("path");
  } finally {
    await tab.close();
  }
});
