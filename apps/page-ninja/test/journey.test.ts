// A link typed in, its page fetched as a copy, and the game played on it to the next screenful. The page is a small
// one served here, so nothing goes to the web.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { launchChrome, load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { serve } from "../src/serve.ts";

setDefaultTimeout(90_000); // slow: headless Chrome, and a level played at the speed a person sees it

const rows = Array.from({ length: 50 }, (_, i) => `<tr><td><a href="/f${i}">folder-${i}</a></td><td>What changed in number ${i}</td><td>${i} days ago</td></tr>`).join("");
const PAGE = `<!doctype html><html><head><title>gln</title><script>document.title = "its script ran"</script><style>body { font: 14px sans-serif; margin: 30px } td { height: 42px; width: 300px } nav a { margin-right: 60px }</style></head>
  <body onload="document.title = 'its script ran'"><nav><a href="/a">Code</a> <a href="/b">Issues</a> <a href="/c">Actions</a> <button>Star</button></nav><table>${rows}</table></body></html>`;

let chrome: Awaited<ReturnType<typeof launchChrome>>, game: ReturnType<typeof serve>, site: ReturnType<typeof Bun.serve>;
beforeAll(async () => {
  site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response(PAGE, { headers: { "content-type": "text/html" } }) });
  game = serve(0);
  chrome = await launchChrome();
});
afterAll(() => { chrome?.stop(); game?.stop(true); site?.stop(true); });

test("a link becomes a level, the rope catches its links, and the door leads down the page", async () => {
  const copy = `${game.url}page?url=${encodeURIComponent(site.url.href)}`;
  const shell = await openTab(chrome.cdp, { w: 1100, h: 700 });
  await load(chrome.cdp, shell, `${game.url}#${site.url}`, 0);
  await waitFor(shell, "the game in its frame", "window.pageNinjaShell?.state()?.phase === 'play'", 30_000);

  const tab = await openTab(chrome.cdp, { w: 1100, h: 700 });
  await load(chrome.cdp, tab, copy, 0);
  await waitFor(tab, "a level", "window.pageNinja?.state().phase === 'play'", 30_000);
  expect(await tab.eval<string>("document.title")).toBe("gln");

  const mouse = (type: string) => tab.call("Input.dispatchMouseEvent", { type, button: "left", clickCount: 1, x: 200, y: 200 });
  await mouse("mousePressed");
  await waitFor(tab, "the rope to catch", "pageNinja.state().hooked");
  await mouse("mouseReleased");
  await waitFor(tab, "the rope to let go", "!pageNinja.state().hooked");

  await tab.eval("pageNinja.order('way')");
  await waitFor(tab, "the next level", "pageNinja.state().level === 2 && pageNinja.state().phase === 'play'", 60_000);
  expect(await tab.eval<boolean>("scrollY > 300 && pageNinja.state().falls === 0")).toBe(true);
  expect([...shell.noise, ...tab.noise].filter((n) => n.startsWith("uncaught"))).toEqual([]);
});

test("another site can't ask for a copy, and only web links are fetched", async () => {
  const ask = (url: string, headers = {}) => fetch(`${game.url}page?url=${encodeURIComponent(url)}`, { headers });
  expect((await ask(site.url.href, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await ask(site.url.href, { host: "evil.example" })).status).toBe(403);
  expect((await ask("file:///etc/hosts")).status).toBe(502);
  const good = await ask(site.url.href);
  expect(good.headers.get("content-security-policy")).toContain("sandbox allow-scripts;");
  expect(await good.text()).not.toContain("<script>");
});
