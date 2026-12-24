// The camera behind `bun run flow <app>`: stands on each screen of an app's list in a fresh headless browser, on every
// device it asks for, and keeps the picture with a count of what was on it.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor, type Chrome } from "../chrome.ts";
import type { AppFlow, Device, Pose, Seen, Step } from "../../packages/cms/src/flow-shapes.ts";

/** What a script in the page can use: `controls()` is every button and link in view, `say(e)` the words on one, `press` presses one by its words. */
export const HANDS = `
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const inView = (e, r = e.getBoundingClientRect()) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const drawn = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const say = (e) => (e.getAttribute("aria-label") || e.innerText || e.value || e.title || "").trim().split("\\n")[0].replace(/\\s+/g, " ").slice(0, 60);
  const controls = () => [...document.querySelectorAll("a[href],button:not([disabled]),input[type=submit],input[type=button],summary,label[for],[role=button],[role=tab],[role=link]")].filter((e) => drawn(e) && say(e) && (document.querySelector(":modal")?.contains(e) ?? true));
  const press = (words) => { const e = controls().find((c) => say(c) === words); if (!e) throw new Error('no button says "' + words + '"'); e.click(); };
`;

/** The words and buttons in view as the picture is taken, and its biggest words. */
const SEEN = `(() => {${HANDS}
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let words = 0, main, big = 0;
  for (let n; (n = walk.nextNode());) {
    const p = n.parentElement; if (!p || p.closest("script,style")) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect(); if (!inView(p, r)) continue;
    const said = n.data.split(/\\s+/).filter((w) => /[\\p{L}\\p{N}]/u.test(w)); words += said.length;
    const size = parseFloat(getComputedStyle(p).fontSize);
    if (size > big && /\\p{L}{2}/u.test(n.data)) { big = size; main = { say: said.join(" ").slice(0, 60), x: r.x / innerWidth, y: r.y / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight }; }
  }
  return { words, buttons: [...document.querySelectorAll("button,a[href],input,select,[role=button]")].filter((e) => inView(e)).length, main };
})()`;

type Told = (id: string, no: string | null) => void;
export const firstLine = (e: unknown) => (e instanceof Error ? e.message : String(e)).split("\n")[0]!.slice(0, 200);

/** Runs `use` with a browser and the app's dev server, and stops both after. */
export async function onSite<T>(app: string, use: (chrome: Chrome, url: string) => Promise<T>): Promise<T> {
  const chrome = await launchChrome();
  try {
    const site = await startVite(app);
    try { return await use(chrome, site.url); } finally { site.stop(); }
  } finally { chrome.stop(); }
}

/** Takes these screens' pictures from the site at `url`: `atOnce` screens side by side, each on all its devices. */
export async function shoot({ cdp }: Chrome, url: string, app: Pick<AppFlow, "ready" | "setup" | "atOnce">, steps: readonly Step[], devices: readonly Device[], out: string, told: Told = () => {}): Promise<void> {
  const visit = async (d: Device) => {
    const tab = await openTab(cdp, d, d.mobile, true);
    return {
      tab, run: (js: string) => tab.eval(`(async () => {${HANDS}${app.setup ?? ""}\n${js}\n})()`),
      open: async (path: string) => {
        await load(cdp, tab, new URL(path, url).href, 1500);
        if (app.ready) await waitFor(tab, "the app", app.ready, 60_000);
      },
    };
  };
  // a `before` runs once and every screen that asks for it gets its cookies: a site turns away somebody who signs up fifty times
  const jars = new Map<string, Promise<object[]>>();
  const cookies = (before: NonNullable<Pose["before"]>) => {
    const key = `${before.path}\n${before.js}`, jar = jars.get(key) ?? (async () => {
      const { tab, run, open } = await visit(devices[0]!);
      try { await open(before.path); await run(before.js); return (await tab.call("Network.getCookies", { urls: [url] })).cookies; } finally { await tab.close(); }
    })();
    jars.set(key, jar);
    return jar;
  };
  const left = [...steps];
  const work = async () => { for (let s; (s = left.shift());) await one(s); };
  const one = async ({ id, shot }: Step) => {
    let no: string | null = shot ? null : "no way to stand on it yet";
    if (shot) await Promise.all(devices.map(async (d) => {
      const { tab, run, open } = await visit(d);
      try {
        if (shot.before) await tab.call("Network.setCookies", { cookies: await cookies(shot.before) });
        await open(shot.path);
        if (shot.js) await run(shot.js);
        await Bun.sleep(shot.settle ?? 2000);
        const seen = await tab.eval<Seen>(SEEN), { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 82 });
        writeFileSync(join(out, `${id}-${d.id}.jpg`), Buffer.from(data, "base64"));
        writeFileSync(join(out, `${id}-${d.id}.json`), JSON.stringify(seen));
      } catch (e) { no = `${d.name}: ${firstLine(e)}`; }
      finally { await tab.close(); }
    }));
    told(id, no);
  };
  await Promise.all(Array.from({ length: app.atOnce ?? 1 }, work));
}
