// A maker's preview deploy, on the repo page (#6987, #6988): one whose code can't be fetched says so in a sentence, with
// no git word on the screen (the runner's own log is folded under Details for a developer); a green one says what's
// next, Deploy, and that button lands on the Deploy panel. The real deploy then says its steps in the same words, and
// once it's done its List it on eqosys card is the only one on the page (#7117). The app is the real worker, with a fake runner; the page is
// served from source, so this needs a browser (Bun.WebView) and skips without one.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLucide } from "../src/lucide-subset.ts";
import { review } from "../src/deploy-review.ts";
import type { Runner } from "../src/preview.ts";
import { local } from "./app-kit.ts";
import { closeView, openView } from "./webview.ts";

setDefaultTimeout(60_000);

const browser = typeof Bun.WebView === "function";
const src = join(import.meta.dir, "../src");
let server: ReturnType<typeof Bun.serve>;
let view: InstanceType<typeof Bun.WebView>;
let scratch = "";
/** Whether the fake runner's fetch of the repo fails the way git does. */
let cloneFails = true;

beforeAll(async () => {
  if (!browser) return;
  const call = await local({ GH_CLI: "off" });
  const runner: Runner = {
    async exec(cmd, _cwd, out) {
      const line = cmd.join(" ");
      if (line.startsWith("git clone") && cloneFails) { out("fatal: not a git repository (or any of the parent directories): .git\n"); return 128; }
      if (line.includes("rev-parse")) out(`${(await review(call.env, "ana", "lab")).tip}\n`);
      if (line.includes("bun -e")) out('RB {"adopt":false,"edge":true,"box":false}\n');
      if (line.includes("rustybuns deploy")) out('url: "https://lab-preview.ana.workers.dev"\n');
      return 0;
    },
    fetch: async () => ({ status: 200 }),
  };
  call.env.PREVIEW_RUNNER = runner;
  const send = (url: string, body: unknown) => call("ana", url, { method: "POST", body: JSON.stringify(body) });
  await send("/api/login", { name: "ana" });
  await send("/api/repos", { name: "lab", visibility: "public" });
  await send("/api/repos/ana/lab/files", { path: "package.json", content: "{}" });
  await send("/api/repos/ana/lab/do/commit?path=package.json", { message: "package.json" });
  scratch = mkdtempSync(join(tmpdir(), "preview-words-"));
  await buildLucide(src, join(scratch, "lucide.min.js"), join(scratch, ".lucide"));
  const built = async (entry: string) => (await Bun.build({ entrypoints: [join(src, entry)], target: "browser", format: "iife" })).outputs[0]!.text();
  const commands = await built("commands-global.ts"), uiKit = await built("ui-global.ts");
  // A repo opens on its first file, and the file page imports its live socket (an ES module, as build.ts makes it).
  // Without it the page drew, then turned into "Couldn't open this page". The socket itself is turned away: this server
  // only answers HTTP, so the page works the way it does with the connection down.
  const sock = await (await Bun.build({ entrypoints: [join(src, "page-socket.ts")], target: "browser", format: "esm" })).outputs[0]!.text();
  const file = (path: string, type: string) => new Response(Bun.file(path), { headers: { "content-type": type } });
  const js = (body: string) => new Response(body, { headers: { "content-type": "text/javascript" } });
  server = Bun.serve({
    port: 0,
    fetch: (req) => {
      const { pathname, search } = new URL(req.url);
      if (pathname === "/") return file(join(src, "client.html"), "text/html");
      if (pathname === "/vendor/lucide.min.js") return file(join(scratch, "lucide.min.js"), "text/javascript");
      if (pathname === "/ui.js") return js(uiKit);
      if (pathname === "/commands.js") return js(commands);
      if (pathname === "/page-socket.js") return js(sock);
      if (req.headers.get("upgrade")?.toLowerCase() === "websocket") return new Response("no sockets here", { status: 503 });
      if (pathname.startsWith("/fonts/")) return file(join(src, pathname), "text/css");
      // The browser is ana, signed in; the worker is at another origin, so the browser's Origin would read as cross-site.
      const headers = new Headers(req.headers); headers.delete("origin"); headers.delete("sec-fetch-site");
      return call("ana", pathname + search, { method: req.method, headers, body: req.body });
    },
  });
  view = await openView(`http://localhost:${server.port}/#/r/ana/lab`);
}, 90_000);
afterAll(() => { if (browser) { closeView(view); server?.stop(true); rmSync(scratch, { recursive: true, force: true }); } });

const ev = (js: string) => view.evaluate(js);
async function until(js: string, what: string, ms = 20_000) {
  for (let i = 0; i < ms / 100; i++) { if (await ev(js)) return; await Bun.sleep(100); }
  // A browser that died on a loaded runner answers every question with undefined (#6716): say which it was.
  if ((await ev(`1 + 1`)) !== 2) throw new Error(`never saw ${what}: the browser stopped answering`);
  throw new Error(`never saw ${what}; at ${await ev(`location.href`)} the panel said: ${await ev(`document.querySelector("#preview")?.innerText ?? "(no #preview on the page, which said: " + document.querySelector("#app")?.innerText.slice(0, 300) + ")"`)}`);
}
/** The preview panel's text as a person sees it: a closed Details for a developer, and hidden notes, left out. */
const seen = () => ev(`document.querySelector("#preview").innerText`) as Promise<string>;
/** Press Deploy a preview and wait until `step` ends as `status`. */
const press = async (step: string, status: string) => {
  await ev(`(toPanel(document.querySelector("#preview")), document.querySelector("#preview-run").click())`);
  await until(`!!document.querySelector('#preview [data-step="${step}"].${status}') && !document.querySelector("#preview-run").disabled`, `${step} ${status}`);
};

test.skipIf(!browser)("a preview that can't get the code says so with no git word; a green one points to Deploy, and the deploy after it says the same words with one card", async () => {
  await until(`!!document.querySelector("#preview-run") && !document.querySelector("#preview-run").disabled`, "Deploy a preview");

  await press("clone", "failed");
  const failed = await seen();
  expect(failed).toContain("Couldn't get the code.");
  expect(failed).toContain("couldn't get this repo's code");
  expect(failed).not.toMatch(/\b(git|clone|fatal|commit|branch|rev-parse)\b/i);
  // The raw words are one click away, for a developer.
  expect(await ev(`document.querySelector("#preview details.devlog pre").textContent`)).toContain("fatal: not a git repository");

  cloneFails = false;
  await press("destroy", "done");
  await until(`!!document.querySelector("#preview .list-card")`, "the next step");
  const green = await seen();
  expect(green).toContain("Your preview worked. Next, Deploy keeps it online");
  expect(green).not.toMatch(/\b(git|clone|fatal|torn down)\b/i);
  expect(await ev(`document.querySelector("#preview .list-card a").href`)).toContain("eqosys.qntbr.com/?tab=studio");
  await ev(`document.querySelector("#preview [data-next-deploy]").click()`);
  await until(`document.querySelector("#deploy").getClientRects().length > 0`, "the Deploy panel");

  // The real deploy (#7117): its steps in the preview's words, its log under Details for a developer, and after it one card.
  await until(`!!document.querySelector("#deploy-run") && !document.querySelector("#deploy-run").disabled`, "Deploy to prod");
  await ev(`document.querySelector("#deploy-run").click()`);
  await until(`!!document.querySelector('#dp-run [data-step="check"].done') && !document.querySelector("#deploy-run").disabled`, "the deploy's check done");
  await ev(`document.querySelector('#dp-run [data-step="deploy"]').click()`);
  await until(`!!document.querySelector("#dp-run details.devlog")`, "the deploy step's sentence");
  const steps = await ev(`document.querySelector("#dp-run").innerText`) as string;
  expect(steps).toContain("get the code");
  expect(steps).toContain("put it online");
  expect(steps).toContain("It went online.");
  expect(steps).not.toMatch(/\b(git|clone|commit)\b/i);
  expect(await ev(`document.querySelector("#dp-run details.devlog pre").textContent`)).toContain("lab-preview.ana.workers.dev");
  await until(`document.querySelectorAll(".list-card").length === 1`, "one List it on eqosys card");
  expect(await ev(`!!document.querySelector("#dp-run .list-card") && !document.body.innerText.includes("Next, Deploy keeps it online")`)).toBe(true);
  // Closed, it stays closed.
  await ev(`(toPanel(document.querySelector("#deploy")), document.querySelector("#dp-run [data-list-close]").click())`);
  await until(`!document.querySelector(".list-card")`, "the card closed");
});
