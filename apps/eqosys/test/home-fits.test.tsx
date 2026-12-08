// The home fits the window: on a desktop or a phone the page never scrolls sideways (the rows scroll inside themselves),
// and a phone's tabs sit along the bottom of the screen.
// The library's grid once sized its one column to its widest row, so a normal desktop window had to zoom far out to see it.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { chromeStartMs, launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { Document } from "../src/app/Document.tsx";
import { AppPage, Home } from "../src/app/pages.tsx";
import { Login } from "../src/app/Login.tsx";
import { APPS } from "../src/apps.ts";
import type { Studio } from "../src/studios.ts";
import type { Listing } from "../src/listings.ts";

setDefaultTimeout(60_000); // every page at desktop and phone size in headless Chrome

const me = { id: "1", email: "a@example.com", name: "Ada" } as never;
// A studio as the Studio tab shows it: a long name, a few people, and a shelf with every kind of door.
const studios: Studio[] = [{ id: "qntbr", name: "QNTBR, a business with a long enough name to wrap", kind: "business", role: "owner", members: 3, space: null,
  people: [{ name: "Ada Lovelace-Byron", email: "ada@example.com", role: "owner" }, { name: "Bo", email: "bo@example.com", role: "admin" }, { name: "Cy", email: "cy@example.com", role: "maker" }],
  apps: [...APPS.slice(0, 8).map((a, i) => ({ id: a.id, name: a.name, play: a.origins[0] ?? null, make: i % 2 ? "qntbr/repo" : null, ship: a.origins.length ? "live" as const : "not deployed" as const, shipped: i === 0 ? { stage: "production", version: "0.0.1+abc1234", at: Date.UTC(2026, 10, 6, 14, 2) } : null })),
    // A studio's own game, listed: its row says where players find it, with a link inside the sentence (#7122).
    { id: "moon-hop", name: "Moon Hop", play: null, make: null, ship: "live" as const, shipped: null, state: "listed" as const,
      draft: { studio: "qntbr", id: "moon-hop", name: "Moon Hop", genre: "Games", origins: ["https://moon-hop.example"] } }] }];
// A studio's game listed yesterday, so the library shows its New in the Library shelf too.
const fresh: Listing = { id: "moon-hop", name: "Moon Hop, a studio game with a long enough name to wrap", kind: "game", genre: "Games", origins: ["https://moon-hop.example"], starts: ["play"],
  maturity: "experimental", studio: { id: "moon", name: "Moonlight Games, a studio with a long name" }, state: "listed", note: "", at: Date.now() - 86_400_000 };
const page = (tab: "library" | "studio") => "<!doctype html>" + renderToStaticMarkup(<Document><Home apps={[...APPS, fresh]} counts={new Map()} t0={0} me={me} mine={undefined} hub={null} everyone={null} unlocks={new Map([[APPS[0]!.id, new Map([["x", 1]])]])} tab={tab} studios={studios} /></Document>);
const game = () => "<!doctype html>" + renderToStaticMarkup(<Document><AppPage app={APPS.find((a) => a.shot) ?? APPS[0]!} mine={undefined} unlocks={new Map()} t0={0} /></Document>);
const srv = Bun.serve({ port: 0, fetch: async (r) => {
  const p = new URL(r.url).pathname, file = Bun.file(join(import.meta.dir, "../public", p));
  if (p === "/login") return new Response("<!doctype html>" + renderToStaticMarkup(<Document><Login ask={null} me={null} social={[]} t0={0} opens="new" game={APPS.find((a) => a.shot) ?? APPS[0]!} /></Document>), { headers: { "content-type": "text/html" } });
  if (p === "/app") return new Response(game(), { headers: { "content-type": "text/html" } });
  if (p === "/" || p === "/studio") return new Response(page(p === "/" ? "library" : "studio"), { headers: { "content-type": "text/html" } });
  return (await file.exists()) ? new Response(file) : new Response("", { status: 404 });
} });

let chrome: Awaited<ReturnType<typeof launchChrome>>;
beforeAll(async () => { chrome = await launchChrome(); }, chromeStartMs + 30_000); // past Chrome's start-or-explain budget, so a cold runner's stall says why (#6830)
afterAll(() => { chrome?.stop(); srv.stop(); });

test("the library, the Studio tab and a game's page are no wider than the window, desktop to phone", async () => {
  for (const path of ["/", "/studio", "/app"])
    for (const [w, h, mobile] of [[1512, 945, false], [1440, 900, false], [1000, 800, false], [768, 1024, true], [414, 896, true], [390, 844, true], [320, 640, true]] as const) {
      const tab = await openTab(chrome.cdp, { w, h }, mobile);
      await load(chrome.cdp, tab, `http://127.0.0.1:${srv.port}${path}`, 500);
      expect({ path, w, page: await tab.eval<number>("document.documentElement.scrollWidth") }).toEqual({ path, w, page: w });
      // On a phone the tabs are a bar along the bottom of the screen, under the thumb; wider, they sit with the greeting.
      if (w <= 640 && path !== "/app") expect({ path, w, bar: await tab.eval<number>("Math.round(document.querySelector('.home .tabs').getBoundingClientRect().bottom)") }).toEqual({ path, w, bar: h });
      await tab.close();
    }
});

// A game's page uses a wide window: the picture takes most of it with the words beside, and a margin either side stays clear
// for a streamer's camera or chat. On a phone the words go under the picture.
test("a game's page puts its picture beside the words on a wide window and above them on a phone", async () => {
  const where = `(() => { const s = document.querySelector(".shot").getBoundingClientRect(), w = document.querySelector(".words").getBoundingClientRect();
    return { beside: w.left >= s.right, under: w.top >= s.bottom, shot: Math.round(s.width), gutter: Math.round(document.querySelector(".pane").getBoundingClientRect().left) }; })()`;
  for (const [w, h, mobile] of [[1920, 1080, false], [1440, 900, false], [390, 844, true]] as const) {
    const tab = await openTab(chrome.cdp, { w, h }, mobile);
    await load(chrome.cdp, tab, `http://127.0.0.1:${srv.port}/app`, 500);
    const at = await tab.eval<{ beside: boolean; under: boolean; shot: number; gutter: number }>(where);
    if (mobile) expect({ w, under: at.under }).toEqual({ w, under: true });
    else {
      expect({ w, beside: at.beside, wide: at.shot > w * 0.45 }).toEqual({ w, beside: true, wide: true });
      expect(at.gutter).toBeGreaterThan(w * 0.04);
    }
    await tab.close();
  }
});

// The Studio row's next step and the sign-up page's game card (#7122). The Listed line was a flex row, so "its page" and its full stop
// each took a line of their own; the card's 16:9 frame, meant for its picture, shaped its words too and left a tall empty box.
test("the Listed line keeps its link inside the sentence and the sign-up card hugs its words, phone to desktop", async () => {
  const together = `(() => { const a = [...document.querySelectorAll(".shelf .step a")].find((e) => e.textContent === "its page"), r = [...a.getClientRects()].at(-1),
    dot = document.createRange(); dot.selectNode(a.nextSibling); const d = dot.getBoundingClientRect(); return Math.abs(d.left - r.right) < 2 && Math.abs(d.bottom - r.bottom) < 4; })()`;
  const hugs = `(() => { const c = document.querySelector(".came"), h = (q) => c.querySelector(q)?.getBoundingClientRect().height ?? 0;
    return c.getBoundingClientRect().height <= Math.max(h("img, svg"), h("b") + h("small")) + 20; })()`;
  for (const [w, h, mobile] of [[1440, 900, false], [768, 1024, true], [390, 844, true]] as const) {
    const tab = await openTab(chrome.cdp, { w, h }, mobile);
    await load(chrome.cdp, tab, `http://127.0.0.1:${srv.port}/studio`, 500);
    expect({ w, together: await tab.eval<boolean>(together) }).toEqual({ w, together: true });
    await load(chrome.cdp, tab, `http://127.0.0.1:${srv.port}/login`, 500);
    expect({ w, hugs: await tab.eval<boolean>(hugs) }).toEqual({ w, hugs: true });
    await tab.close();
  }
});
