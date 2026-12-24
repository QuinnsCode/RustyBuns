// Finds a plain site's screens: starts at its front page, presses every link and button on each screen it meets, and
// keeps each one that looks new, with the way there. What it drafts is an app's list for `bun run flow`, for a person to
// name and fix. It works on the app's own dev server, and never presses what deletes, pays or signs out.
import { load, openTab, type Chrome, type Tab } from "../chrome.ts";
import type { Step } from "../../packages/cms/src/flow-shapes.ts";
import { firstLine, HANDS } from "./camera.ts";

interface Way { path: string; presses: string[] }
interface View { path: string; same: boolean; name: string; lines: string[]; on: { say: string; path?: string }[] }
interface Screen extends Way { id: string; name: string; view: View; to: { say: string; id: string }[] }
export interface Limits { /** Screens to keep. */ screens: number; /** Buttons to try on one screen. */ presses: number; /** Pages to keep of one kind (`/app/a`, `/app/b`). */ alike: number }
export interface Found { steps: Step[]; /** What it left alone, and why. */ skipped: string[] }

/** Pages looked at side by side, each in a browser of its own. */
const HANDS_ON = 4;
const RISKY = /\b(?:delete|remove|erase|reset|pay|buy|purchase|unsubscribe|(?:sign|log) ?out)\b/i;
/** `on`: every button and link, those to another page of this site with its address, those that leave the site left out. */
const VIEW = `(() => {${HANDS}
  const here = location.pathname + location.search, on = new Map();
  for (const e of controls()) {
    const to = e.matches("a[href]") ? new URL(e.href, location.href) : null;
    if (to && (to.origin !== location.origin || e.hasAttribute("download"))) continue;
    const path = to && to.pathname + to.search;
    if (path === here && !to.hash) continue;
    const key = path && path !== here ? path : say(e);
    if (!on.has(key)) on.set(key, { say: say(e), ...(path && path !== here && { path }) });
  }
  const head = ["dialog[open] :is(h1,h2,h3)", "[role=dialog] :is(h1,h2,h3)", "h1", "h2"].flatMap((q) => [...document.querySelectorAll(q)]).find(drawn);
  return { path: here, same: location.href.startsWith(SITE), name: (head?.innerText || document.title || here).trim().split("\\n")[0].slice(0, 60), lines: [...new Set(document.body.innerText.split("\\n").map((l) => l.trim()).filter(Boolean))], on: [...on.values()] };
})()`;

/** The same screen, give or take a line: a menu that opens or a form that swaps in is a new one. */
export function alike(a: readonly string[], b: readonly string[]): boolean {
  const had = new Set(a), both = b.filter((l) => had.has(l)).length;
  return both >= 0.8 * (a.length + b.length - both);
}

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "screen";
/** The kind of page an address is: `/app/one` and `/app/two` are both `/app/`. */
const kindOf = (path: string) => { const p = new URL(path, "http://x").pathname; return /^\/[^/]+\/./.test(p) ? p.replace(/[^/]+\/?$/, "") : null; };

export async function findScreens({ cdp }: Chrome, url: string, { screens: most = 30, presses = 25, alike: ofKind = 2 }: Partial<Limits> = {}, told: (line: string) => void = () => {}): Promise<Found> {
  const site = new URL(url).origin, tabs = await Promise.all(Array.from({ length: HANDS_ON }, () => openTab(cdp, { w: 1280, h: 720 }, false, true)));
  const screens: Screen[] = [], skipped: string[] = [], byPath = new Map<string, Screen>(), kinds = new Map<string, number>();
  // a dialog of the browser's own would hold the page, and a new window would leave this one
  await Promise.all(tabs.map((tab) => tab.call("Page.addScriptToEvaluateOnNewDocument", { source: "window.alert = () => {}; window.confirm = () => false; window.prompt = () => null; window.open = () => null; window.print = () => {};" })));
  const look = async (tab: Tab, { path, presses: way }: Way): Promise<View> => {
    await tab.call("Storage.clearDataForOrigin", { origin: site, storageTypes: "all" });
    await load(cdp, tab, new URL(path, url).href, 1200);
    // a press can leave the page, which would lose the answer of a script still running in it: press, answer, then look
    for (const words of way) { await tab.eval(`(() => {${HANDS} controls(); setTimeout(() => press(${JSON.stringify(words)}), 0); return true; })()`); await Bun.sleep(1200); }
    return tab.eval<View>(VIEW.replace("SITE", () => JSON.stringify(`${site}/`)));
  };
  /** The screen this view is: one already met, or a new one. Null when there is no more room. */
  const meet = (view: View, way: Way): Screen | null => {
    const page = new URL(view.path, url).pathname;
    const had = screens.find((s) => new URL(s.view.path, url).pathname === page && alike(s.view.lines, view.lines));
    if (had) return had;
    if (screens.length >= most) return null;
    // on another page than it started from: that page's address is the way there
    const moved = view.path !== way.path, last = way.presses.at(-1);
    let id = screens.length ? slug(!moved && last ? last : page === "/" ? view.name : page) : "home";
    for (let n = 2, base = id; screens.some((s) => s.id === id); n++) id = `${base}-${n}`;
    const s: Screen = { ...(moved ? { path: view.path, presses: [] } : way), id, name: !moved && last ? `${view.name}: ${last}` : view.name, view, to: [] };
    screens.push(s);
    told(`${String(screens.length).padStart(3)}  ${s.name}  (${[s.path, ...s.presses].join(" › ")})`);
    return s;
  };
  try {
    meet(await look(tabs[0]!, { path: "/", presses: [] }), { path: "/", presses: [] });
    for (const s of screens) {
      const pass = (say: string, why: string) => skipped.push(`${s.id} › ${say}: ${why}`);
      const tries: { say: string; path?: string; way: Way }[] = [];
      for (const [i, { say, path }] of s.view.on.entries()) {
        const known = path && byPath.get(path), kind = path ? kindOf(path) : null;
        if (RISKY.test(say)) pass(say, "it could delete, pay or sign out");
        else if (i >= presses) pass(say, `past the first ${presses} buttons`);
        else if (known) { if (known !== s) s.to.push({ say, id: known.id }); }
        else if (kind && (kinds.get(kind) ?? 0) >= ofKind) pass(say, `one more page like ${kind}`);
        else {
          if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
          tries.push({ say, path, way: path ? { path, presses: [] } : { path: s.path, presses: [...s.presses, say] } });
        }
      }
      while (tries.length) {
        if (screens.length >= most) { for (const { say } of tries) pass(say, `there are ${most} screens already`); break; }
        const some = tries.splice(0, HANDS_ON), views = await Promise.all(some.map(({ way }, i) => look(tabs[i]!, way).catch(firstLine)));
        for (const [i, { say, path, way }] of some.entries()) {
          const view = views[i]!;
          if (typeof view === "string") { pass(say, view); continue; }
          if (!view.same) { pass(say, "it leaves the site"); continue; }
          const next = meet(view, way);
          if (!next) { pass(say, `there are ${most} screens already`); continue; }
          if (path) byPath.set(path, next);
          if (next !== s && !s.to.some((t) => t.id === next.id)) s.to.push({ say, id: next.id });
        }
      }
    }
  } finally { await Promise.all(tabs.map((tab) => tab.close())); }
  return {
    skipped,
    steps: screens.map((s): Step => ({ id: s.id, part: "Found by pressing", name: s.name, why: "",
      shot: { path: s.path, ...(s.presses.length && { js: s.presses.map((p) => `press(${JSON.stringify(p)}); await wait(1200);`).join(" ") }) }, to: s.to })),
  };
}

/** The list as the file a person fixes. */
export const draft = (app: string, title: string, steps: readonly Step[]) => `// ${title} as the screens a person walks through, for \`bun run flow ${app}\`. Drafted by \`bun run flow ${app} --find\`, which
// pressed every button it could reach signed out: put the screens in the order people meet them, name them, say why each
// one is there, and add the ones behind a sign-in (a pose's \`before\`).
import type { AppFlow } from "../../../packages/cms/src/flow-shapes.ts";

export default {
  title: ${JSON.stringify(title)},
  steps: [
${steps.map((s) => `    { id: ${JSON.stringify(s.id)}, part: ${JSON.stringify(s.part)}, name: ${JSON.stringify(s.name)}, why: ${JSON.stringify(s.why)},
      shot: ${JSON.stringify(s.shot)},
      to: [${(s.to ?? []).map((t) => JSON.stringify(t)).join(", ")}] },`).join("\n")}
  ],
} satisfies AppFlow;
`;
