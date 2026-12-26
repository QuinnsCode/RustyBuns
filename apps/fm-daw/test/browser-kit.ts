// One headless Chrome (scripts/chrome.ts) and the app's vite dev server for a test file's page journeys: `useBrowser()`
// starts both before the file's tests and stops them after; `chrome` and `vite` fill in once it has. A desktop
// build runs with none (CHROME=none, `noBrowser` in scripts/ci-apps.ts), so a page test runs `test.skipIf(!hasChrome)`, as the others do.
import { afterAll, afterEach, beforeAll } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromePath, chromeStartMs, launchChrome, load, openTab as open, startVite, waitFor, type Tab } from "../../../scripts/chrome.ts";
export { waitFor } from "../../../scripts/chrome.ts";

export const hasChrome = !!chromePath();
export let chrome: Awaited<ReturnType<typeof launchChrome>>;
export let vite: Awaited<ReturnType<typeof startVite>>;

/** Chrome's start-or-explain budget or vite's 60 s to answer, whichever is longer, with room to spare. */
const startMs = Math.max(chromeStartMs, 60_000) + 15_000;

/**
 * The page is composited in software. WebGL still runs (SwiftShader on CI, the GPU on a Mac) and `readPixels` reads what it
 * drew, but with CI's software GL the compositor's frames shared SwiftShader with the page's WebGL and held a Studio page's
 * load to ~20 s; composited in software it loads in ~2 s, same picture (#7037).
 */
const TEST_FLAGS = ["--disable-gpu-compositing"];

/** Chrome (no sound card: real time with stand-in speakers, plus `TEST_FLAGS` and any `flags`) and vite, for this file's tests. */
export function useBrowser(...flags: string[]) {
  beforeAll(async () => {
    if (!hasChrome) return;
    const app = join(import.meta.dir, "..");
    // the dev server's config imports .rustybuns/vite.ts, which `rustybuns boundary` writes (as `bun run build` does)
    if (!existsSync(join(app, ".rustybuns/vite.ts"))) {
      const made = Bun.spawnSync(["bunx", "rustybuns", "boundary"], { cwd: app, stdout: "pipe", stderr: "pipe" });
      if (made.exitCode !== 0) throw new Error(`rustybuns boundary: ${made.stderr.toString()}`);
    }
    [chrome, vite] = await Promise.all([launchChrome(["--disable-audio-output", ...TEST_FLAGS, ...flags]), startVite(app)]);
  }, startMs); // not the file's test timeout: a Chrome that stalls once on a cold CI runner (#6241) gets its retry and its report
  afterEach(closeTabs);
  afterAll(() => { chrome?.stop(); vite?.stop(); });
}

/**
 * `page` (such as "decks.html") loaded once before the file's tests, until `ready` is true in it: vite compiles a page
 * and its modules on its first load, which on a slow CI runner took most of a 30 s test (#7504). Call after `useBrowser`.
 */
export function warmPage(page: string, ready = "true") {
  beforeAll(async () => {
    if (!hasChrome) return;
    const tab = await open(chrome.cdp, { w: 1280, h: 800 });
    try { await load(chrome.cdp, tab, `${vite.url}${page}`, 0); await waitFor(tab, `${page} up`, ready, 60_000); } finally { await tab.close(); }
  }, 130_000);
}

/**
 * Before `tab`'s next page load, WebGL's draw calls do nothing: the scene still builds, ticks and answers its harness,
 * but software GL on a CI runner no longer spends seconds a frame filling pixels no test reads. For a journey that
 * checks state, not pictures, whose page work runs on its frames (a meter's fall, a poll on a busy main thread).
 */
export const noDraws = (tab: Tab) =>
  tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `for (const f of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) {
    const draw = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...args) { if (globalThis.testDraws) draw.apply(this, args); };
  }` });

/** After `noDraws`, the page's WebGL draws again (or stops): for the one part of a journey that reads the picture. */
export const draws = (tab: Tab, on: boolean) => tab.eval<void>(`void (globalThis.testDraws = ${on})`);

/**
 * The shared bar's corner boxes, [left, top, width, height] for the logo, the You chip and the bar, once the
 * words in the account chip (the name, Sign out) and the You chip are drawn in their own font (a fallback draws them a few px off, #7502, #7872).
 */
export const SHELL_BOXES = `(async () => { for (const q of [".qs-account .eq-who", ".qs-account .eq-btn", "#qs-you .nm"]) { const e = document.querySelector(q); if (e?.textContent) await document.fonts.load(getComputedStyle(e).font, e.textContent); } await document.fonts.ready; return [".qs-logo", "#qs-you", ".qs-shell"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }); })()`;
/** Whether the names and the chip's Sign out are in a font the app ships and has loaded, not whatever `system-ui` is on this machine (#7606, #7872). */
export const NAMES_SHIPPED = `[".qs-account .eq-who", ".qs-account .eq-btn", "#qs-you .nm"].every((q) => { const e = document.querySelector(q); if (!e) return true; const family = getComputedStyle(e).fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, ""); return [...document.fonts].some((f) => f.family.replace(/^["']|["']$/g, "") === family && f.status === "loaded"); })`;

const opened: Tab[] = [];
/** scripts/chrome.ts's `openTab`, kept on a list that `closeTabs` empties: a failed test leaves no tab drawing into the next. */
export const openTab = async (...args: Parameters<typeof open>) => {
  const tab = await open(...args);
  opened.push(tab);
  return tab;
};
/** Close every tab `openTab` opened. `useBrowser` runs it after each test; a file with its own Chrome hooks it itself. */
export const closeTabs = async () => { for (const tab of opened.splice(0)) await tab.close(); };
