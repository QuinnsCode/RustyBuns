// Bundle the Worker (the fetch handler and the file Durable Object) and copy
// the pages: the site, the game, the feature list the home page's strip reads, the API reference and the MCP page. No framework.
import { mkdir, copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { headersFile, inlineScriptHashes } from "./src/security.ts";
import { officeClientFor } from "./src/office-client.ts";
import { features } from "./features.ts";
import { LINK_HEADER, LLMS_TXT, ROBOTS_TXT } from "./src/discover.ts";
import { buildGitpath } from "./src/gitpath/build.ts";
import { buildLucide } from "./src/lucide-subset.ts";
import { isLocale, localize, pickLocale } from "../../packages/cms/src/locale.ts";
import { buildPlayKit } from "./src/play-kit.ts";
import { UNKERNEL_DIR, UNKERNEL_VERSION } from "./scripts/unkernel-files.ts";

await mkdir("dist/client", { recursive: true });
// The home page's styles and script go to content-hashed files, so a deploy that changes only one
// leaves the other cached, and the HTML itself is small. 'self' covers them, so the CSP needs no hash.
const home = await readFile("src/client.html", "utf8");
// The style is the head's; the script is the one at the end (the page's own code mentions <style> in strings).
const head = home.slice(0, home.indexOf("</head>"));
const css = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)];
const js = [...home.slice(head.length).matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (css.length !== 1 || js.length !== 1) throw new Error(`src/client.html: expected one inline <style> in the head and one inline <script>, found ${css.length} and ${js.length}`);
await mkdir("dist/client/assets", { recursive: true });
const hashed = async (body: string, ext: string) => {
  const name = `app-${new Bun.CryptoHasher("sha256").update(body).digest("hex").slice(0, 10)}.${ext}`;
  await writeFile(`dist/client/assets/${name}`, body);
  return `/assets/${name}`;
};
const cssUrl = await hashed(css[0]![1]!, "css");
// The landing page's words (content/landing.json, edited with `bun run cms`) go in for the script's empty `C`,
// with each translation in content/<lang>/landing.json; the page reads ?lang=, then the browser's languages.
if (!js[0]![1]!.includes("\nconst C = {};\n")) throw new Error("src/client.html: the script lost its `const C = {};` for content/landing.json");
const C = await wordsOf("landing");
const jsUrl = await hashed(js[0]![1]!.replace("\nconst C = {};\n", () => `\nconst C = ${C};\n`), "js");
// The link-preview card: src/og.jpeg (1200x630) is copied and tagged only once it exists, so no tag points at a 404.
const ogOrigin = "https://codesplitter.notryanquinn.workers.dev";
const hasOg = await Bun.file("src/og.jpeg").exists();
if (hasOg) await copyFile("src/og.jpeg", "dist/client/og.jpeg");
const ogTags = hasOg
  ? `<meta property="og:site_name" content="codeSplitter"><meta property="og:type" content="website"><meta name="description" content="Every line is its own record, so people and agents edit the same file at once without stepping on each other."><meta property="og:title" content="codeSplitter"><meta property="og:description" content="Every line is its own record, so people and agents edit the same file at once without stepping on each other."><meta property="og:image" content="${ogOrigin}/og.jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="codeSplitter"><meta name="twitter:description" content="Every line is its own record, so people and agents edit the same file at once without stepping on each other."><meta name="twitter:image" content="${ogOrigin}/og.jpeg">\n`
  : "";
await writeFile("dist/client/index.html", home
  .replace(css[0]![0], () => `<link href="${cssUrl}" rel="stylesheet">`)
  .replace(js[0]![0], () => `<script src="${jsUrl}"></script>`)
  .replace("</head>", () => `${ogTags}</head>`));
await copyFile("src/play.html", "dist/client/play.html");
// The game's code city mode, which play.html loads on #c/<name>.
await copyFile("src/city.js", "dist/client/city.js");
// Reports a hidden game or room found (src/found.js), for the game, the city, gitpath and the profile.
await copyFile("src/found.js", "dist/client/found.js");
// The shop interiors it loads when you walk up to a ground floor (city.js: SHOP_MODULES).
await mkdir("dist/client/city-shops", { recursive: true });
for (const f of await readdir("src/city-shops")) await copyFile(`src/city-shops/${f}`, `dist/client/city-shops/${f}`);
// The QR code for the desktop's phone pairing link, drawn here so a desktop offline still makes one.
// The avatar parts and drawing (packages/util/src/avatar.ts), which the profile editor and the code city both import.
const av = await Bun.build({ entrypoints: ["../../packages/util/src/avatar.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "avatar.js" });
if (!av.success) { for (const l of av.logs) console.error(l); process.exit(1); }
const qr = await Bun.build({ entrypoints: ["../../packages/util/src/qr.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "qr.js" });
if (!qr.success) { for (const l of qr.logs) console.error(l); process.exit(1); }
// Self-heal: the "copy a fix prompt for your agent" text (src/fix-prompt.ts) behind a failure's toast.
const fp = await Bun.build({ entrypoints: ["src/fix-prompt.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "fix-prompt.js" });
if (!fp.success) { for (const l of fp.logs) console.error(l); process.exit(1); }
// The parts of @rustybuns/util a game imports when it plays from its repo (src/play.ts), as modules under /play-kit/. eqosys's is the stand-in
// that asks the page around the game.
await buildPlayKit("dist/client/play-kit");
// The UI kit (packages/ui) as a plain script that sets `ui` (ui.toast, ...) for the page's classic script (src/ui-global.ts).
const ui = await Bun.build({ entrypoints: ["src/ui-global.ts"], outdir: "dist/client", target: "browser", format: "iife", minify: true, naming: "ui.js" });
if (!ui.success) { for (const l of ui.logs) console.error(l); process.exit(1); }
// The commands and Cmd+K palette (@rustybuns/util) as a plain script that sets `rbCommands` (src/commands-global.ts).
const cg = await Bun.build({ entrypoints: ["src/commands-global.ts"], outdir: "dist/client", target: "browser", format: "iife", minify: true, naming: "commands.js" });
if (!cg.success) { for (const l of cg.logs) console.error(l); process.exit(1); }
// Live sockets that survive a deploy (src/page-socket.ts): the file page's and the game's.
const ps = await Bun.build({ entrypoints: ["src/page-socket.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "page-socket.js" });
if (!ps.success) { for (const l of ps.logs) console.error(l); process.exit(1); }
// The Terminal tab (src/terminal.ts, #6887): its code, and unkernel's web build under /unkernel/<version>/, beside the kernel
// and image the UNKERNEL bucket serves at that path (src/unkernel.ts). The page loads both only when the tab opens.
const term = await Bun.build({ entrypoints: ["src/terminal.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "terminal.js", define: { UNKERNEL_VERSION: JSON.stringify(UNKERNEL_VERSION) } });
if (!term.success) { for (const l of term.logs) console.error(l); process.exit(1); }
await mkdir(`dist/client/unkernel/${UNKERNEL_VERSION}/_chunks`, { recursive: true });
for (const f of ["web.mjs", "_chunks/core.mjs", "_chunks/client.mjs", "_chunks/vk-host.mjs", "_chunks/vk-shader.mjs"]) await copyFile(`${UNKERNEL_DIR}/dist/${f}`, `dist/client/unkernel/${UNKERNEL_VERSION}/${f}`);
// The TV view's limits (src/tv-limits.ts): the vein folds its lanes by the viewer's preset.
const tv = await Bun.build({ entrypoints: ["src/tv-limits.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "tv-limits.js" });
if (!tv.success) { for (const l of tv.logs) console.error(l); process.exit(1); }
// gitpath: a file's history played down a highway (src/gitpath/): its page, script and sample.
await buildGitpath("dist/client");
await copyFile("src/features.html", "dist/client/features.html");
// Built from src/features/, one file per feature (features.ts).
await writeFile("dist/client/features.json", JSON.stringify(features()) + "\n");
// Not api.html: Cloudflare serves that at /api, over the Worker's JSON.
await copyFile("src/api.html", "dist/client/reference.html");
await copyFile("src/mcp.html", "dist/client/mcp.html");
// The deploy and health map: its page, and its logic (src/deploy-map.ts) bundled for the browser.
await copyFile("src/map.html", "dist/client/map.html");
const dm = await Bun.build({ entrypoints: ["src/deploy-map.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "deploy-map.js" });
if (!dm.success) { for (const l of dm.logs) console.error(l); process.exit(1); }
// A game being made (/make.html?repo=owner/name): its page, and its script (src/make-page.ts).
await copyFile("src/make.html", "dist/client/make.html");
const mk = await Bun.build({ entrypoints: ["src/make-page.ts"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "make-page.js" });
if (!mk.success) { for (const l of mk.logs) console.error(l); process.exit(1); }
// Watch Mervin work and the swarm week: each page, and its replay (src/<name>-replay.ts) bundled for the browser.
for (const name of ["mervin", "swarm"]) {
  await copyFile(`src/${name}-watch.html`, `dist/client/${name}-watch.html`);
  const r = await Bun.build({ entrypoints: [`src/${name}-replay.ts`], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: `${name}-replay.js` });
  if (!r.success) { for (const l of r.logs) console.error(l); process.exit(1); }
}
// The swarm week's data (scripts/swarm-week.ts) and the merge round it plays at the git wall (scripts/swarm-round.ts).
await copyFile("src/swarm-week.json", "dist/client/swarm-week.json");
await copyFile("src/swarm-round.json", "dist/client/swarm-round.json");
// The swarm explained with dots: its page, and the stage (src/swarm-stage.js, over swarm-sim.ts and swarm-story.ts),
// which the landing page mounts too.
await copyFile("src/swarm.html", "dist/client/swarm.html");
// The page that frames both swarm demos, "We got git problems with agent swarm" (/git-problems.html).
await copyFile("src/git-problems.html", "dist/client/git-problems.html");
// What code mode and WebMCP save an agent, measured (/webmcp).
await copyFile("src/webmcp.html", "dist/client/webmcp.html");
// The helpers' case files: /mervin, /ester and /dexter (a page each, one shared stylesheet, no script).
for (const f of ["mervin.html", "ester.html", "dexter.html", "trio.css"]) await copyFile(`src/${f}`, `dist/client/${f}`);
// The road a change takes (/concepts): its page, and its stage (src/concepts-stage.js, over pipeline.ts), which the landing page mounts too.
await copyFile("src/concepts.html", "dist/client/concepts.html");
// Its words (content/concepts.json) come in the same way as the landing page's: every language, picked in the page.
const conceptWords = await wordsOf("concepts");
const cs = await Bun.build({ entrypoints: ["src/concepts-stage.js"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "concepts-stage.js",
  plugins: [{ name: "concept-words", setup: (b) => { b.onLoad({ filter: /[\\/]content[\\/]concepts\.json$/ }, () => ({ contents: `export default ${conceptWords};`, loader: "js" })); } }] });
if (!cs.success) { for (const l of cs.logs) console.error(l); process.exit(1); }
const ss = await Bun.build({ entrypoints: ["src/swarm-stage.js"], outdir: "dist/client", target: "browser", format: "esm", minify: true, naming: "swarm-stage.js" });
if (!ss.success) { for (const l of ss.logs) console.error(l); process.exit(1); }
// The pages' security headers, the same ones the Worker puts on its answers (src/security.ts),
// with the hashes of the pages' inline scripts: the enforced CSP runs those and no others.
const pages = ["index.html", "play.html", "features.html", "reference.html", "mcp.html", "map.html", "make.html", "mervin-watch.html", "swarm-watch.html", "swarm.html", "git-problems.html", "webmcp.html", "concepts.html"];
const hashes = new Set<string>();
for (const page of pages) for (const h of inlineScriptHashes(await readFile(`dist/client/${page}`, "utf8"))) hashes.add(h);
// What a cold agent finds at the root (src/discover.ts): llms.txt, robots.txt and a Link header on /.
await writeFile("dist/client/llms.txt", LLMS_TXT);
await writeFile("dist/client/robots.txt", ROBOTS_TXT);
// The 3D office (Agent Office, by WebDevCody) at /office/, on the office-preview stage alone (#3423 slice 2):
// `rustybuns deploy --stage office-preview` says so in RUSTYBUNS_STAGE. Any other build drops a copy left from one.
const office = await officeClientFor(process.env.RUSTYBUNS_STAGE);
await writeFile("dist/client/_headers", headersFile([...hashes], process.env.PAGES_ORIGIN ? new URL(process.env.PAGES_ORIGIN).origin : "", office) + `\n/\n  link: ${LINK_HEADER}\n` + "\n/assets/*\n  cache-control: public, max-age=31536000, immutable\n");
// Geist, served from here (no Google Fonts call): the stylesheet, both variable fonts and their license.
await mkdir("dist/client/fonts", { recursive: true });
for (const f of ["geist.css", "Geist-Variable.woff2", "GeistMono-Variable.woff2", "LICENSE.txt"]) await copyFile(`src/fonts/${f}`, `dist/client/fonts/${f}`);
// Lucide (the icons) and three.js (the game's 3D engine) the same way, from the pinned
// packages, so no visitor's browser asks a CDN for them.
await mkdir("dist/client/vendor", { recursive: true });
for (const [from, to] of [
  ["lucide/LICENSE", "lucide-LICENSE.txt"],
  ["three/build/three.module.min.js", "three.module.js"], ["three/LICENSE", "three-LICENSE.txt"],
]) await copyFile(`node_modules/${from}`, `dist/client/vendor/${to}`);
// Only the icons the source names (src/lucide-subset.ts), not the whole 358 KB set.
await buildLucide("src", "dist/client/vendor/lucide.min.js", "dist/.lucide");
// Resolve packages as wrangler does for workerd, and leave node:* to the runtime
// (nodejs_compat). Without it Better Auth takes its browser build, whose stand-in
// AsyncLocalStorage is one slot shared by every request: overlapping requests
// clear each other's state and getSession throws "No request state found".
const r = await Bun.build({ entrypoints: ["src/worker.ts"], outdir: "dist/worker", target: "browser", conditions: ["workerd", "worker"], external: ["node:*", "cloudflare:*"], format: "esm", naming: "worker.js",
  // Minified, so a cold isolate parses less; the linked map (uploaded with it, worker.sourceMaps)
  // keeps Workers Logs traces naming the source.
  minify: true, sourcemap: "linked" });
if (!r.success) { for (const l of r.logs) console.error(l); process.exit(1); }
// The CLI as one file for Bun or Node, so anyone can install it from the site (GET /install.sh
// fetches it and adds the shebang). Tree-shaking leaves just the tool list and the HTTP call.
const cli = await Bun.build({ entrypoints: ["cli.ts"], outdir: "dist/client", target: "node", format: "cjs", minify: true, naming: "cli.js" });
if (!cli.success) { for (const l of cli.logs) console.error(l); process.exit(1); }

/** A page's words (content/<name>.json) as a script expression: the English object alone, or every language and a pick. */
async function wordsOf(name: string): Promise<string> {
  const words = await readFile(`content/${name}.json`, "utf8");
  const source: unknown = JSON.parse(words);
  const langs = (await readdir("content", { withFileTypes: true })).filter((d) => d.isDirectory() && isLocale(d.name)).map((d) => d.name).sort();
  // Each language's words, as authored: no fixed shape here, the page reads them.
  const all = new Map<string, unknown>([["en", source]]);
  for (const lang of langs) {
    const f = Bun.file(`content/${lang}/${name}.json`);
    if (await f.exists()) all.set(lang, localize(source, JSON.parse(await f.text())));
  }
  if (all.size === 1) return words.trim();
  return `(() => {
  const all = ${JSON.stringify(Object.fromEntries(all))};
  const lang = (${pickLocale.toString()})([new URLSearchParams(location.search).get("lang"), ...(navigator.languages || [navigator.language])], Object.keys(all), "en");
  document.documentElement.lang = lang;
  return all[lang];
})()`;
}
