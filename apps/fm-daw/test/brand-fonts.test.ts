// Qollab's two faces on every page (src/brand.css): Russo One, the thick one, and Exo 2, the thin one. Each page is opened
// signed out in headless Chrome and asked which face each piece of text on screen is set in.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(300_000); // eleven pages, three of them 3D rooms drawn in software on CI's runners
useBrowser();

const PAGES = ["door.html", "index.html", "amp.html", "builder.html", "decks.html", "jam.html", "listen.html", "remote.html", "rooms.html", "speakers.html", "studio.html", "course.html"];
/** Besides the two (a circuit's drawing keeps its own lettering, so text inside an svg isn't asked): readouts stay in the mono face, and the Cmd+K button (shared with every app) wears the system's. */
const ALSO = ["IBM Plex Mono", "system-ui"];
// A face loads only once laid-out text asks for it: reading offsetHeight lays the page out now, not on its next frame.
const BRAND_LOADED = `document.body.offsetHeight >= 0 && document.readyState === "complete" && [...document.fonts].some((f) => f.status === "loaded" && /Exo 2|Russo One/.test(f.family))`;
/** On a miss: each face and its status, so the error says whether a font is still loading, failed or was never asked for (#7402). */
const FONT_STATUS = `[...document.fonts].map((f) => f.family.replace(/["']/g, "") + " " + f.weight + ": " + f.status)`;
const FACES = `[...new Set([...document.querySelectorAll("body *")]
  .filter((el) => !el.closest("svg") && el.getClientRects().length &&[...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
  .map((el) => getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "").trim()))]`;

test.skipIf(!hasChrome)("every page's text is in Russo One or Exo 2", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  try {
    for (const page of PAGES) {
      await load(chrome.cdp, tab, `${vite.url}${page}`, 0);
      await waitFor(tab, `${page}: a brand face loaded`, BRAND_LOADED, 60_000, FONT_STATUS);
      const faces = await tab.eval<string[]>(FACES);
      expect({ page, others: faces.filter((f) => f !== "Russo One" && f !== "Exo 2" && !ALSO.includes(f)) }).toEqual({ page, others: [] });
      expect(faces.some((f) => f === "Russo One" || f === "Exo 2")).toBe(true);
    }
  } finally { await tab.close(); }
});
