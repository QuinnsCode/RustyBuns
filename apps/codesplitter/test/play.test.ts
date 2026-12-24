// A game played from its repo (src/play.ts): the real starter, served with no build, changed by a file saved whole and by a
// code-mode program, and opened to an AI by a prompt whose token reaches this repo alone.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPlayKit } from "../src/play-kit.ts";
import { KIT, outside } from "../src/play.ts";
import { local } from "./app-kit.ts";

const STARTER = join(import.meta.dir, "../../starter-game");
const FILES = ["index.html", "package.json", "content/first-screen.json", "src/eqosys.ts", "src/game.ts", "src/main.ts", "src/style.css"];
const read = (path: string) => readFileSync(join(STARTER, path), "utf8");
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

test("the prompt's key saves a file of this game and nothing else, and a file that won't run says why", async () => {
  const made = await (await send("ana", `${at}/play-prompt`, {})).json() as { prompt: string; play: string };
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
  // Another game of hers, a stranger's save, and a prompt asked for by a token are all refused.
  await send("ana", "/api/repos", { name: "other", visibility: "public" });
  expect((await send(null, "/api/repos/ana/other/play/src/a.ts", "1", "PUT", auth)).ok).toBe(false);
  expect((await send("bo", `${at}/play/src/game.ts`, "1", "PUT")).status).toBe(403);
  expect((await send(null, `${at}/play-prompt`, {}, "POST", auth)).ok).toBe(false);
  // A fresh prompt ends the last one's key.
  await send("ana", `${at}/play-prompt`, {});
  expect((await send(null, `${at}/play/src/game.ts`, "1", "PUT", auth)).status).toBe(401);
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
