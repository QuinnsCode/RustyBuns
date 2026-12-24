// The Full Circle loop before any deploy, on this machine: eqosys's real routes and party on one loopback port, codeSplitter in-process
// on another, and headless Chrome. A maker signs in to both, names a game in their studio and makes it from the starter; what they get
// is /play/<id>, the game running from its repo. play-link.test.ts walks it. Only eqosys's sign-in page and the /play route's few lines
// in worker.tsx are stood in for: the page itself (app/play.tsx) and its script are the real ones.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyD1Migrations, d1, durableObject, serve } from "@rustybuns/shell-bun";
import { newKey } from "@rustybuns/util/token";
import { PlayPage } from "../src/app/play.tsx";
import { backCookie, playView } from "../src/back.ts";
import { pageCsp } from "../src/csp.ts";
import type { Env } from "../src/env.ts";
import { handle } from "../src/handle.ts";
import { Hub } from "../src/qollab/hub.ts";
import { Party } from "../src/qollab/party.ts";
import { ADMIN, PASSWORD } from "./kit.ts";
import { buildPlayKit } from "../../codesplitter/src/play-kit.ts";
import { local } from "../../codesplitter/src/local.ts";
import worker from "../../codesplitter/src/worker.ts";
import { freePort, launchChrome, load, openTab, type Chrome, type Tab } from "../../../scripts/chrome.ts";

const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const CLIENT = join(import.meta.dir, "../src/app/play.client.ts");

export async function playRig() {
  const [port, csPort] = [await freePort(), await freePort()], base = `http://127.0.0.1:${port}`, CS = `http://localhost:${csPort}`;
  const conf: Env = { DB: d1(":memory:") as never, BETTER_AUTH_SECRET: "test-secret-".padEnd(40, "x"), BETTER_AUTH_URL: base, SUPER_ADMIN_EMAIL: ADMIN, EQOSYS_SIGNING_KEY: await newKey(), LOOPBACK_RETURNS: "1", CODESPLITTER_URL: CS };
  await applyD1Migrations(conf.DB as never, join(import.meta.dir, "../migrations"));
  conf.PARTY = durableObject(Party as never, conf) as never;
  conf.HUB = durableObject(Hub as never, conf) as never;

  const dir = mkdtempSync(join(tmpdir(), "play-rig-"));
  await buildPlayKit(join(dir, "play-kit"));
  // The page's script, with the one line commands.client.ts mounts it by.
  const main = join(dir, "main.ts");
  await Bun.write(main, `import { mountPlay } from ${JSON.stringify(CLIENT)};\nObject.assign(window, { __play: mountPlay(document.getElementById("play"), document.getElementById("play-invite")) });\n`);
  const built = await Bun.build({ entrypoints: [main], target: "browser", minify: true });
  if (!built.success) throw new AggregateError(built.logs, "play.client.ts didn't build");
  const client = (await built.outputs[0]!.text()).replaceAll("</script", "<\\/script");

  const ASSETS = { fetch: async (r: Request) => { const f = Bun.file(join(dir, new URL(r.url).pathname)); return await f.exists() ? new Response(f) : new Response(null, { status: 404 }); } };
  const cs = await local({ BETTER_AUTH_SECRET: "test-secret-".padEnd(40, "y"), BETTER_AUTH_URL: CS, EQOSYS_ISSUER: base, GH_CLI: "off", LOADER: true, ASSETS });
  const csServer = Bun.serve({ hostname: "localhost", port: csPort, idleTimeout: 60, fetch: (req) => worker.fetch(req, cs.env) });

  /** Who the stand-in sign-in page signs in next. */
  let next = "";
  const shell = serve<unknown>({ hostname: "127.0.0.1", port });
  shell.mount({ fetch: async (req: Request) => {
    const u = new URL(req.url);
    if (u.pathname === "/login" && req.method === "GET") {
      const ask = Object.fromEntries(["app", "return", "challenge", "state", "nonce"].flatMap((k) => { const v = u.searchParams.get(k); return v ? [[k, v]] : []; }));
      const cookie = req.headers.get("cookie");
      return (await handle(new Request(`${base}/do/signin`, { method: "POST", headers: { origin: base, ...(cookie ? { cookie } : {}) }, body: new URLSearchParams({ ...ask, email: next, password: PASSWORD }) }), conf))!;
    }
    const id = /^\/play\/([^/]+)$/.exec(u.pathname)?.[1];
    if (id) {
      const v = await playView(req, conf, id);
      if (v === "login") return new Response(null, { status: 302, headers: { location: "/login", "set-cookie": backCookie(req, u.pathname + u.search)! } });
      if (!v) return new Response("You need a fresh link", { status: 404, headers: { "content-type": "text/plain" } });
      const page = renderToStaticMarkup(createElement(PlayPage, { ...v, from: CS, search: u.searchParams }));
      return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body>${page}<script type="module" nonce="rig">${client}</script>`,
        { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": pageCsp("'nonce-rig'", undefined, CS) } });
    }
    return (await handle(req, conf)) ?? new Response("not here", { status: 404 });
  } } as never, {});

  const post = (path: string, form: Record<string, string>, cookie = "") => fetch(base + path, { method: "POST", redirect: "manual", headers: { origin: base, ...(cookie && { cookie }) }, body: new URLSearchParams(form) });
  const signUp = async (name: string, email: string) => cookiesOf(await post("/do/signup", { name, email, password: PASSWORD }));

  /** A maker: an account, a studio, a draft named `title`, and its repo in codeSplitter, as New game and Make it leave them. */
  async function maker(name: string, email: string, title: string) {
    const cookie = await signUp(name, email);
    const tool = async (t: string, args: unknown) => (await (await fetch(`${base}/api/tools/${t}`, { method: "POST", headers: { origin: base, cookie, "content-type": "application/json" }, body: JSON.stringify(args) })).json()).result;
    const studio = (await tool("eq_studio_make", { name: `${name}'s Games`, kind: "solo" })).id;
    const to = new URL((await post("/do/new-game", { studio, title }, cookie)).headers.get("location")!), id = to.searchParams.get("starter")!;
    next = email;
    const start = await fetch(`${CS}/api/auth/sign-in/social`, { method: "POST", headers: { "content-type": "application/json", origin: CS }, body: JSON.stringify({ provider: "eqosys", callbackURL: `${CS}/` }) });
    const login = await fetch((await start.json() as { url: string }).url, { redirect: "manual" });
    const code = (await fetch(new URL(login.headers.get("location")!, base), { redirect: "manual" })).headers.get("location")!;
    const theirs = cookiesOf(await fetch(code, { redirect: "manual", headers: { cookie: cookiesOf(start) } }));
    const as = async (path: string, body: unknown, method = "POST") => {
      const r = await fetch(`${CS}/api${path}`, { method, headers: { "content-type": "application/json", origin: CS, cookie: theirs }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
      return r.json();
    };
    const owner = `${name.toLowerCase()}-makes`;
    await as("/handle", { name: owner });
    await as("/github/starter", { name: id, title });
    const repo = `${owner}/${id}`;
    const { prompt, play, solo } = await as(`/repos/${repo}/play-prompt`, {}) as { prompt: string; play: string; solo: string };
    return { id, repo, title, prompt, play, solo, cookie, tool, as, key: /Bearer (cst_[\w-]+)/.exec(prompt)![1]! };
  }

  let chrome: Chrome | undefined;
  /** The game's page as `email` opens it, in a browser of their own; `game` evals inside the game's frame. */
  async function player(email: string, url: string, size = { w: 900, h: 700 }, mobile = false) {
    chrome ??= await launchChrome();
    const { cdp } = chrome, tab = await openTab(cdp, size, mobile, true);
    next = email;
    await load(cdp, tab, url, 0);
    return { cdp, tab, game: gameIn(cdp, tab) };
  }
  return { base, CS, conf, cs, signUp, maker, player, stop() { chrome?.stop(); shell.stop(); void csServer.stop(true); cs.close(); rmSync(dir, { recursive: true, force: true }); } };
}

/** Evals in the sandboxed frame inside `tab`: Chrome runs it in a process of its own, so it is a target of its own. */
export function gameIn(cdp: Chrome["cdp"], tab: Tab) {
  let session = "";
  async function attach() {
    const { targetInfo: { browserContextId } } = await tab.call("Target.getTargetInfo");
    const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{ type: "iframe" }] });
    const frame = targetInfos.find((t: { browserContextId: string }) => t.browserContextId === browserContextId);
    if (!frame) throw new Error("no game frame yet");
    session = (await cdp.send("Target.attachToTarget", { targetId: frame.targetId, flatten: true })).sessionId;
  }
  async function run<T = unknown>(expression: string): Promise<T> {
    if (!session) await attach();
    const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, session).catch((e: unknown) => { session = ""; throw e; });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  /** Waits for `expr` to be true in the game, through a reload of its frame. */
  async function wait(what: string, expr: string, ms = 15_000, state = "document.body?.innerText") {
    for (const end = Date.now() + ms; ;) {
      if (await run<boolean>(`!!(${expr})`).catch(() => false)) return;
      if (Date.now() > end) throw new Error(`never ${what}: ${JSON.stringify([await run(state).catch(String), await run("[location.href, window.__playErrors, document.body?.innerText.slice(0, 400)]").catch(String)])}`);
      await Bun.sleep(100);
    }
  }
  return { run, wait };
}
