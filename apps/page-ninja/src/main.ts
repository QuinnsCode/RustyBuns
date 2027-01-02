// The page with the link box. The game itself runs inside the frame (src/play.ts).
import { addCommands } from "@rustybuns/util/commands";
import { check, int, obj, oneOf, str } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";

const need = <T extends Element>(sel: string, type: { new (): T }): T => { const e = document.querySelector(sel); if (!(e instanceof type)) throw new Error(`no ${sel}`); return e; };
const box = need("#url", HTMLInputElement), frame = need("#page", HTMLIFrameElement), mark = need("#mark", HTMLAnchorElement), wait = need("#wait", HTMLElement);
const FIRST = "https://github.com/constantterm/gln";
const Said = obj({ pageNinja: obj({ phase: oneOf(["reading", "play", "dead", "done"]), level: int(1, 1e6), total: int(0, 1e6), falls: int(0, 1e6) }) });
const Link = obj({ url: str(4000) });
let now: ReturnType<typeof Said>["pageNinja"] | null = null;

function play(link: string) {
  const url = /^https?:\/\//i.test(link) ? link : `https://${link}`;
  box.value = url;
  now = null;
  wait.textContent = `Fetching ${URL.parse(url)?.host ?? url}`;
  frame.classList.add("waiting");
  history.replaceState(null, "", `#${url}`);
  frame.src = `/page?url=${encodeURIComponent(url)}`;
}
addEventListener("message", (e) => {
  const m = e.source === frame.contentWindow && check(Said, e.data);
  if (!m) return;
  if (!now) { frame.classList.remove("waiting"); frame.focus(); }
  now = m.pageNinja;
});
// With no game in it, the frame has the reason why.
frame.addEventListener("load", () => frame.classList.remove("waiting"));
need("#go", HTMLFormElement).addEventListener("submit", (e) => { e.preventDefault(); if (box.value.trim()) play(box.value.trim()); });

const order = (pageNinja: string) => () => { frame.contentWindow?.postMessage({ pageNinja }, "*"); frame.focus(); };
addCommands([
  { name: "page_ninja_play", title: "Play on a page", group: "Game", ask: "A link", description: "Fetches a web page and starts the game on it.", inputSchema: { type: "object", properties: { url: { type: "string", description: "The page's link" } }, required: ["url"] }, execute: (a) => play(Link(a).url) },
  { name: "page_ninja_retry", title: "Start this level again", group: "Game", keys: "R", description: "Starts this level again.", execute: order("retry") },
  { name: "page_ninja_way", title: "Show me a way through", group: "Game", keys: "H", description: "Plays one way through this level, from start to door.", execute: order("way") },
  { name: "page_ninja_skip", title: "Skip to the next level", group: "Game", keys: "N", description: "Scrolls to the next screenful of the page.", execute: order("skip") },
  { name: "page_ninja_state", title: "How it is going", group: "Game", description: "The level, whether the ninja is alive, the gold and the falls.", annotations: { readOnlyHint: true }, execute: () => now },
]);
mountPalette({ button: true });

Object.assign(window, { pageNinjaShell: { state: () => now } });
mark.href = `javascript:${encodeURIComponent(await (await fetch("/play.js")).text())}`;
mark.addEventListener("click", (e) => e.preventDefault());
play(location.hash.slice(1) || FIRST);
