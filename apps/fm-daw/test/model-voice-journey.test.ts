// The patch editor's String and Bar voices (#8010): on the desk, pick the Keys track, open Sound, switch the voice to
// String and then Bar, and each shows its own knobs; the Bar's Tuned | Free switch takes a press. At phone width the
// panel fits the screen. In headless Chrome over CDP (scripts/chrome.ts).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000);
useBrowser();

test.skipIf(!hasChrome)("the patch editor opens the plucked String and the struck Bar, each with its own knobs, at laptop and phone widths", async () => {
  for (const size of [{ w: 1280, h: 800 }, { w: 390, h: 844 }]) {
    const tab = await openTab(chrome.cdp, size);
    try {
      await load(chrome.cdp, tab, `${vite.url}desk`, 0);
      const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
      const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
      const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });

      await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
      const start = await page<{ x: number; y: number }>(`(() => { const b = document.querySelector(".gate .play").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      await mouse("mousePressed", start.x, start.y);
      await mouse("mouseReleased", start.x, start.y);
      await until("the desk", `!document.querySelector(".gate")`);

      const keys = await page<number>(`fmdaw.state().tracks.findIndex((t) => t.name === "Keys")`);
      await page(`document.querySelector('.track-name[data-track="${keys}"]').click()`);
      await page(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Sound").click()`);
      const voice = (name: string) => `[...document.querySelectorAll('.patch [aria-label="Voice"] button')].find((b) => b.textContent === "${name}")`;
      await until("the voice switch", `!!${voice("String")}`);
      const legends = () => page<string[]>(`[...document.querySelectorAll(".patch legend .silk")].map((l) => l.textContent)`);
      const sliders = () => page<string[]>(`[...document.querySelectorAll(".patch .op.carrier")].flatMap((f) => [...f.querySelectorAll("label, .silk")].map((x) => x.textContent.trim().toLowerCase()))`);

      await page(`${voice("String")}.click()`);
      await until("the String panel", `${voice("String")}.getAttribute("aria-checked") === "true"`);
      expect(await page<string>(`document.querySelector(".patch-head h2 .dim").textContent`)).toContain("plucked string");
      expect((await legends()).slice(0, 2)).toEqual(["String", "Ring"]);
      expect((await sliders()).join(" ")).toContain("pick point");

      await page(`${voice("Bar")}.click()`);
      await until("the Bar panel", `${voice("Bar")}.getAttribute("aria-checked") === "true"`);
      expect(await page<string>(`document.querySelector(".patch-head h2 .dim").textContent`)).toContain("struck bar");
      expect((await legends()).slice(0, 2)).toEqual(["Bar", "Ring"]);
      expect((await sliders()).join(" ")).toContain("mallet");
      expect((await sliders()).join(" ")).not.toContain("pick point");
      const free = `[...document.querySelectorAll(".patch .op.carrier button")].find((b) => b.textContent === "Free")`;
      await page(`${free}.click()`);
      await until("a free bar", `${free}.getAttribute("aria-checked") === "true" || ${free}.classList.contains("on")`);

      // nothing in the panel pushes the page sideways
      expect(await page<number>(`document.documentElement.scrollWidth - innerWidth`)).toBeLessThanOrEqual(0);
      expect(await page<number>(`[...document.querySelectorAll(".patch .op.carrier")].filter((f) => f.getBoundingClientRect().right > innerWidth + 1).length`)).toBe(0);
    } finally {
      await tab.close();
    }
  }
});
