// A game played from its repo (src/play.ts): the real starter, served with no build, changed by a file saved whole and by a
// code-mode program, and opened to an AI by a prompt whose token reaches this repo alone.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPlayKit } from "../src/play-kit.ts";
import { ERROR_MAX, ERRORS_MAX, FRESH_MS, teller } from "../src/maker/said.ts";
import { KIT, outside } from "../src/play.ts";
import config from "../rustybuns.config.ts";
import { local } from "./app-kit.ts";

const STARTER = join(import.meta.dir, "../../starter-game");
const FILES = ["index.html", "package.json", "content/first-screen.json", "content/world.json", "src/eqosys.ts", "src/game.ts", "src/main.ts", "src/scene.ts", "src/style.css"];
const read = (path: string) => readFileSync(join(STARTER, path), "utf8");
/** What the config lets one address ask for in a minute. */
const most = (name: "PLAY_LIMIT" | "AUTH_LIMIT") => { const b = config.bindings?.[name]; if (b?.type !== "ratelimit") throw new Error(`${name} is not a rate limit`); return b.simple.limit; };
let call: Awaited<ReturnType<typeof local>>, kit = "";
const at = "/api/repos/ana/moon-golf";
const send = (user: string | null, path: string, body: unknown, method = "POST", headers: Record<string, string> = {}) => call(user, path, { method, headers, body: typeof body === "string" ? body : JSON.stringify(body) });

beforeAll(async () => {
  kit = mkdtempSync(join(tmpdir(), "play-kit-"));
  await buildPlayKit(join(kit, "play-kit"));
  const ASSETS = { fetch: async (r: Request) => { const f = Bun.file(join(kit, new URL(r.url).pathname)); return await f.exists() ? new Response(f) : new Response(null, { status: 404 }); } };
  call = await local({ GH_CLI: "off", LOADER: true, EQOSYS_ISSUER: "https://eqosys.example", ASSETS });
  for (const name of ["ana", "bo"]) await send(name, "/api/login", { name });
  await send("ana", "/api/repos", { name: "moon-golf", visibility: "public" });
  for (const path of FILES) await send("ana", `${at}/files`, { path, content: read(path).replaceAll("starter-game", "moon-golf") });
});
afterAll(() => { rmSync(kit, { recursive: true, force: true }); });

test("the starter plays from its repo as it is: page, types gone, words and kit in place, sandboxed", async () => {
  expect((await call(null, `${at}/play`)).headers.get("location")).toBe(`${at}/play/`);
  const page = await call(null, `${at}/play/`), html = await page.text();
  expect(page.headers.get("content-security-policy")).toContain("sandbox allow-scripts allow-pointer-lock;");
  expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'self' https://eqosys.example ");
  expect(html).toContain('src="./src/main.ts"');
  expect(html).toContain(">Make a party</button>");
  expect(html).toContain('<link rel="canonical" href="https://eqosys.example/play/moon-golf">');
  const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)![1]!).imports;
  // The version the page was built from is the one the open game asks for, so a first visit doesn't reload itself.
  expect(await (await call(null, `${at}/play-version`)).json()).toEqual({ version: JSON.parse(/window\.__playAt=(".*?");/.exec(html)![1]!) });
  const game = await call(null, `${at}/play/src/game.ts`);
  expect(game.headers.get("content-type")).toStartWith("text/javascript");
  expect(await game.text()).not.toContain("interface World");
  // Every part of the kit the import map names is really there.
  for (const k of KIT) expect((await call(null, map[k === "index" ? "@rustybuns/util" : `@rustybuns/util/${k}`])).status).toBe(200);
  // JSON is a module to a script that imports it, and itself to anyone else.
  expect(await (await call(null, `${at}/play/content/first-screen.json`, { headers: { "sec-fetch-dest": "script" } })).text()).toStartWith("export default {");
  expect(await (await call(null, `${at}/play/src/game.ts?source`)).text()).toContain("interface World");
  expect((await call(null, `${at}/play/src/nope.ts`)).status).toBe(404);
});

test("the game before the agent's change still runs beside it, and only the maker says which one stays", async () => {
  const at = "/api/repos/ana/fox-post", one = "export const fox = 1;\n", two = "export const fox = 2;";
  await send("ana", "/api/repos", { name: "fox-post", visibility: "public" });
  for (const [path, content] of [["index.html", "<head></head>"], ["src/game.ts", one], ["content/world.json", "{}"]]) await send("ana", `${at}/files`, { path, content });
  await call(null, `${at}/play/`);
  expect((await call(null, `${at}/play-before/`)).status).toBe(404);
  const { prompt } = await (await send("ana", `${at}/play-prompt`, {})).json() as { prompt: string };
  const auth = { authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec(prompt)![1]!}` };
  const kept = async () => await (await call("ana", `${at}/play-kept`)).json() as { changed: string[]; seen: string };
  const changed = async () => (await kept()).changed, now = async () => (await kept()).seen;
  const text = async (where: string, path = "src/game.ts") => (await call(null, `${at}/${where}/${path}?source`)).text();
  const judge = (what: string, seen: string, user: string | null = "ana", headers: Record<string, string> = {}) => send(user, `${at}/play-kept`, { do: what, seen }, "POST", headers).then((r) => r.status);

  const first = await now();
  expect((await send(null, `${at}/play/src/game.ts`, two, "PUT", auth)).status).toBe(200);
  expect(await changed()).toEqual(["src/game.ts"]);
  expect([await text("play"), await text("play-before")]).toEqual([two, one]);
  // The agent can't mark its own work, a stranger can't either, and a change that landed after the maker looked isn't judged unseen.
  const second = await now();
  expect([await judge("keep", second, null, auth), await judge("back", second, "bo"), await judge("keep", first)]).toEqual([401, 403, 409]);
  // What the maker does by hand isn't asked about, and stays when the agent's change goes.
  await send("ana", `${at}/play/content/world.json`, '{"hour":20}', "PUT");
  expect(await changed()).toEqual(["src/game.ts"]);
  expect(await judge("back", await now())).toBe(200);
  expect([await text("play"), await text("play", "content/world.json"), await changed()]).toEqual([one, '{"hour":20}', []]);
  // A change the agent undoes is nothing to ask about, though a save drops the blank last line these files began with; nor is what the maker does next.
  const place = await text("play", "content/world.json");
  for (const t of ['{"hour":3}', place]) await send(null, `${at}/play/content/world.json`, t, "PUT", auth);
  for (const t of [two, one]) await send(null, `${at}/play/src/game.ts`, t, "PUT", auth);
  expect(await changed()).toEqual([]);
  await send("ana", `${at}/play/content/world.json`, '{"hour":21}', "PUT");
  expect(await changed()).toEqual([]);
  // Said yes to, the change is what the next one is held up against.
  await send(null, `${at}/play/src/game.ts`, two, "PUT", auth);
  expect(await judge("keep", await now())).toBe(200);
  expect([await text("play-before"), await changed()]).toEqual([two, []]);
});

test("the prompt's key saves a file of this game and nothing else, and a file that won't run says why", async () => {
  const made = await (await send("ana", `${at}/play-prompt`, {})).json() as { prompt: string; play: string };
  // An AI with no shell is told to say so, not to act as if it had changed the game.
  expect(made.prompt).toContain("tell me so, and that I need an AI that can run commands");
  const key = /Bearer (cst_[\w-]+)/.exec(made.prompt)![1]!, auth = { authorization: `Bearer ${key}` };
  const { files, guide } = await (await call(null, `${at}/play-guide`)).json() as { files: Record<string, string>; guide: string };
  expect(Object.keys(files).sort()).toEqual([...FILES].sort());
  expect(guide).toContain(".state() true to what is on screen");
  const before = await (await call(null, `${at}/play-version`)).text();
  const put = (path: string, text: string) => send(null, `${at}/play/${path}`, text, "PUT", auth).then((r) => r.json()) as Promise<{ changed: boolean; problems: string[] }>;
  const linesOf = async () => (await (await call("ana", `${at}/do/file?path=src/game.ts`)).json() as { lines: { rev: number }[] }).lines, last = Math.max(...(await linesOf()).map((l) => l.rev));
  const was = files["src/game.ts"]!, now = was.replace("export ", "/* mine */ export ");
  expect(await put("src/game.ts", now)).toMatchObject({ changed: true, problems: [] });
  expect(await (await call(null, `${at}/play/src/game.ts`)).text()).toContain("/* mine */");
  expect(await (await call(null, `${at}/play-version`)).text()).not.toBe(before);
  // Only the line that changed is the agent's; the rest keep who wrote them.
  expect((await linesOf()).filter((l) => l.rev > last).length).toBe(1);
  expect((await put("src/bad.ts", "export const a = ;")).problems[0]).toMatch(/src\/bad\.ts/);
  expect((await put("src/bad.ts", 'import * as T from "three"; import "./gone.ts"; T;')).problems).toHaveLength(2);
  // The game's own test runs somewhere else: an agent told to clear every problem must not be sent to add bun:test to package.json.
  expect((await put("test/game.test.ts", 'import { test } from "bun:test"; test("a round", () => {});')).problems).toEqual([]);
  // Another game of hers, a stranger's save, and a prompt asked for by a token are all refused.
  await send("ana", "/api/repos", { name: "other", visibility: "public" });
  expect((await send(null, "/api/repos/ana/other/play/src/a.ts", "1", "PUT", auth)).ok).toBe(false);
  expect((await send("bo", `${at}/play/src/game.ts`, "1", "PUT")).status).toBe(403);
  expect((await send(null, `${at}/play-prompt`, {}, "POST", auth)).ok).toBe(false);
  // A fresh prompt ends the last one's key.
  await send("ana", `${at}/play-prompt`, {});
  expect((await send(null, `${at}/play/src/game.ts`, "1", "PUT", auth)).status).toBe(401);
});

test("a maker takes back their own key for one game: it stops at once, the rest stays, and a new line can be made", async () => {
  const other = "/api/repos/ana/two-keys";
  await send("ana", "/api/repos", { name: "two-keys", visibility: "public" });
  await send("ana", `${other}/files`, { path: "index.html", content: "<h1>hi</h1>" });
  const line = async (game: string) => ({ authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec((await (await send("ana", `${game}/play-prompt`, {})).json() as { prompt: string }).prompt)![1]!}` });
  const save = async (game: string, auth: Record<string, string>, text: string) => (await send(null, `${game}/play/src/note.ts`, text, "PUT", auth)).status;
  const one = await line(at), two = await line(other);
  expect([await save(at, one, "export const n = 1;"), await save(other, two, "export const n = 1;")]).toEqual([200, 200]);
  // The key can't take itself back, and a stranger can't either.
  expect((await send(null, `${at}/play-agent`, {}, "DELETE", one)).status).toBe(401);
  expect((await send("bo", `${at}/play-agent`, {}, "DELETE")).status).toBe(403);
  expect(await (await send("ana", `${at}/play-agent`, {}, "DELETE")).json()).toEqual({ key: null });
  expect([await save(at, one, "export const n = 2;"), await save(other, two, "export const n = 2;")]).toEqual([401, 200]);
  // What the agent saved is still in the game.
  expect(await (await call(null, `${at}/play/src/note.ts`)).text()).toContain("n = 1");
  expect(await save(at, await line(at), "export const n = 3;")).toBe(200);
});

test("an AI reads how its maker's open game is doing, with its key: never fine when nobody has it open, and never in its own words", async () => {
  const { prompt } = await (await send("ana", `${at}/play-prompt`, {})).json() as { prompt: string };
  const auth = { authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec(prompt)![1]!}` };
  expect(prompt).toContain("/play-now");
  const now = async () => (await call(null, `${at}/play-now`, { headers: auth })).json() as Promise<{ open: boolean; answering: boolean; latest: boolean; state: unknown; errors: string[]; say: string; page: string }>;
  const version = async () => ((await (await call(null, `${at}/play-version`)).json()) as { version: string }).version;
  const tell = (said: unknown, user: string | null = "ana", headers: Record<string, string> = {}) => send(user, `${at}/play-now`, { said }, "PUT", headers).then((r) => r.status);
  // A page that plays starts the count of its saves.
  await (await call(null, `${at}/play/`)).text();
  expect(await now()).toMatchObject({ open: false, answering: false, state: null, errors: [], page: expect.stringContaining("/make.html?repo=ana/moon-golf") });

  const oops = 'boom <img src=x onerror="alert(1)"> (src/main.ts, line 3)', said = { version: await version(), running: 4, state: '{"phase":"menu"}', errors: [oops] };
  expect(await tell(said)).toBe(200);
  const res = await call(null, `${at}/play-now`, { headers: auth });
  expect(res.headers.get("content-type")).toStartWith("application/json");
  expect(await res.json()).toMatchObject({ open: true, answering: true, latest: true, state: { phase: "menu" }, errors: [oops] });

  // Only the maker's page says it: not the key, a stranger, or nobody. And only the maker's side reads it.
  const fine = { ...said, errors: [] };
  expect([await tell(fine, null, auth), await tell(fine, "bo"), await tell(fine, null)]).toEqual([401, 403, 401]);
  expect([(await call("bo", `${at}/play-now`)).status, (await call(null, `${at}/play-now`)).status]).toEqual([403, 401]);
  // The wrong shape is refused, and what was known stands.
  for (const bad of [undefined, "fine", { ...said, errors: "none" }, { ...said, errors: Array(ERRORS_MAX + 1).fill("x") }, { ...said, errors: ["x".repeat(ERROR_MAX + 1)] }, { ...said, state: {} }]) expect(await tell(bad)).toBe(400);
  expect((await now()).errors).toEqual([oops]);

  // Open and silent is not fine, nor is the game from before a save, nor one nobody has looked at lately.
  await tell(null);
  expect(await now()).toMatchObject({ open: true, answering: false, state: null });
  await tell({ ...fine, version: "before" });
  expect(await now()).toMatchObject({ open: true, latest: false });
  await tell(fine);
  expect(await now()).toMatchObject({ latest: true, errors: [] });
  await call.env.DB.prepare("UPDATE api_tokens SET game_said = ? WHERE game_said IS NOT NULL").bind(JSON.stringify({ at: Date.now() - FRESH_MS - 1, said: fine })).run();
  expect(await now()).toMatchObject({ open: false, state: null });
});

test("the maker's page passes on a new answer at once, the same one seldom, and says when the game stops answering", () => {
  const t = teller(), ok = { version: "1", running: 1, state: null, errors: [] };
  expect(t.tick(0)).toBeNull();
  t.heard(ok);
  expect(t.tick(2_500)).toEqual({ said: ok });
  t.heard({ ...ok, running: 4 });
  expect(t.tick(5_000)).toBeNull();
  const broken = { ...ok, running: 6, errors: ["boom"] };
  t.heard(broken);
  expect(t.tick(7_500)).toEqual({ said: broken });
  const after = [10_000, 12_500, 15_000, 17_500].map((at) => t.tick(at));
  expect(after.at(-1) ?? after.at(-2)).toEqual({ said: null });
  // Out of sight and back: nothing old is passed on as if it were now.
  t.heard(ok); t.rest();
  expect(t.tick(60_000)).toBeNull();
});

test("the guide is the game's own AGENTS.md: a new game's says what to try first, and what a maker writes there reaches the next agent", async () => {
  const guideNow = async () => (await (await call(null, `${at}/play-guide`)).json() as { guide: string; files: Record<string, string> });
  await send("ana", `${at}/files`, { path: "AGENTS.md", content: read("AGENTS.md") });
  const first = await guideNow();
  expect(first.guide).toContain("Three good first asks");
  expect(first.guide).toContain("Saving a file changes the running game");
  // Said once, not again among the files.
  expect(first.files["AGENTS.md"]).toBeUndefined();
  expect((await send("ana", `${at}/play/AGENTS.md`, "# Moon Golf\n\nThe moon is made of cheese.", "PUT")).status).toBe(200);
  const then = await guideNow();
  expect(then.guide).toContain("made of cheese");
  expect(then.guide).toContain("Saving a file changes the running game");
});

test("a code-mode program reads the game and saves a change in one go", async () => {
  const { prompt } = await (await send("ana", `${at}/play-prompt`, {})).json() as { prompt: string };
  const code = `const { files } = await tools.read_game({ owner: "ana", repo: "moon-golf" });
    return tools.save_game_file({ owner: "ana", repo: "moon-golf", body: { path: "src/main.ts", content: "/* from a program */\\n" + files["src/main.ts"] } });`;
  const headers = { authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec(prompt)![1]}` };
  const r = await (await send(null, "/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "execute", arguments: { code } } }, "POST", headers)).json() as { result: { content: { text: string }[] } };
  expect(r.result.content[0]!.text.replace(/\s/g, "")).toContain('"problems":[]');
  expect(await (await call(null, `${at}/play/src/main.ts`)).text()).toContain("from a program");
});

test("a private repo doesn't play, and a library comes from esm.sh at the version package.json names", async () => {
  await send("ana", "/api/repos", { name: "secret", visibility: "private" });
  await send("ana", "/api/repos/ana/secret/files", { path: "index.html", content: "<h1>hi" });
  for (const p of ["play/", "play-version", "play-guide"]) expect((await call("bo", `/api/repos/ana/secret/${p}`)).status).toBe(404);
  expect(outside('{"dependencies":{"three":"^0.180.0","@rustybuns/util":"^0.1.12"}}')).toEqual({ three: "https://esm.sh/three@0.180.0", "three/": "https://esm.sh/three@0.180.0/" });
});

test("asking for the version reads one row and no file, and still hears of an edit, a new file and a removed one", async () => {
  await (await call(null, `${at}/play/`)).text();
  const env = call.env as unknown as { FILES: { get(id: unknown): unknown }; DB: { prepare(sql: string): unknown } };
  const files = env.FILES, db = env.DB;
  let opened = 0;
  const asked: string[] = [];
  const version = async () => ((await (await call(null, `${at}/play-version`)).json()) as { version: string }).version;
  env.FILES = new Proxy(files, { get: (t, k) => k === "get" ? (id: unknown) => { opened++; return t.get(id); } : Reflect.get(t, k) });
  env.DB = new Proxy(db, { get: (t, k) => { if (k === "prepare") return (sql: string) => { asked.push(sql); return t.prepare(sql); }; const v: unknown = Reflect.get(t, k); return typeof v === "function" ? v.bind(t) : v; } });
  let last = "";
  try {
    last = await version();
    expect(opened).toBe(0);
    expect(asked).toHaveLength(1);
    // The count is live: reading the game itself does open files.
    await (await call(null, `${at}/play/src/game.ts`)).text();
    expect(opened).toBeGreaterThan(0);
  } finally { env.FILES = files; env.DB = db; }
  expect(await version()).toBe(last);
  const moved = async () => {
    const by = Date.now() + 3000;
    let now = last;
    while (now === last && Date.now() < by) {
      await Bun.sleep(20); // sleep: the file counts its edit after it has answered, so this asks again as an open game does
      now = await version();
    }
    expect(now).not.toBe(last);
    last = now;
  };
  expect((await send("ana", `${at}/play/src/game.ts`, "export const a = 1;\n", "PUT")).status).toBe(200);
  await moved();
  await send("ana", `${at}/files`, { path: "src/extra.ts", content: "" });
  await moved();
  await call.env.DB.prepare("DELETE FROM files WHERE owner = 'ana' AND repo = 'moon-golf' AND path = 'src/extra.ts'").run();
  await moved();
});

test("a flood of public reads is refused before it reads anything, and a load with a minute of asking is not", async () => {
  const env = call.env as unknown as Record<string, unknown>, hits = new Map<string, number>();
  const limiter = (max: number) => ({ limit: async ({ key }: { key: string }) => { hits.set(key, (hits.get(key) ?? 0) + 1); return { success: hits.get(key)! <= max }; } });
  const from = (ip: string, path: string) => call(null, `${at}/${path}`, { headers: { "cf-connecting-ip": ip } }).then((r) => r.status);
  env.PLAY_LIMIT = limiter(most("PLAY_LIMIT"));
  env.AUTH_LIMIT = limiter(most("AUTH_LIMIT"));
  try {
    // A page, its files and the kit, then every ask of its busiest minute.
    for (const path of ["play/", ...FILES.map((f) => `play/${f}`), ...KIT.map((k) => `play/_kit/${k}.js`)]) expect(await from("203.0.113.1", path)).toBe(200);
    for (let i = 0; i < 30; i++) expect(await from("203.0.113.1", "play-version")).toBe(200);
    hits.set("play:203.0.113.2", most("PLAY_LIMIT"));
    for (const path of ["play-version", "play/", "play/src/game.ts"]) expect(await from("203.0.113.2", path)).toBe(429);
    hits.set("play-guide:203.0.113.2", most("AUTH_LIMIT") - 1);
    expect([await from("203.0.113.2", "play-guide"), await from("203.0.113.2", "play-guide")]).toEqual([200, 429]);
  } finally { delete env.PLAY_LIMIT; delete env.AUTH_LIMIT; }
});

test("what a page left in window.name is storage only where it is an object's texts", async () => {
  const html = await (await call(null, `${at}/play/`)).text();
  const boot = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).find((s) => s.includes("sessionStorage"))!;
  const code = boot.slice(boot.indexOf("(() => {"));
  const stored = (name: string) => {
    const window: Record<string, unknown> = { name };
    // No localStorage here, as in a sandboxed page; the rest of the boot needs a real page, and stops after storage is set.
    try { new Function("window", "document", "addEventListener", "localStorage", code.replace("void localStorage", "throw 1"))(window, {}, () => {}, undefined); } catch { /* past storage */ }
    return window.localStorage as Storage;
  };
  const kept = stored('{"best":"12","n":5,"o":{}}');
  expect([kept.length, kept.getItem("best"), kept.getItem("n"), kept.getItem("constructor")]).toEqual([1, "12", null, null]);
  for (const bad of ["", "null", "[\"a\"]", "\"text\"", "{oops"]) expect(stored(bad).length).toBe(0);
});
