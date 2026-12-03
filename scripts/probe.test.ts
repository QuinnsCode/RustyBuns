import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HANDLES, MAX_OUT, asyncBody, baseTree, listLines, parse, show } from "./probe.ts";

test("the app, path and flags parse, and a game's default expression is its state", () => {
  expect(parse(["mythic-masters", "?a=hodag&b=squonk"])).toMatchObject({ app: "mythic-masters", path: "/?a=hodag&b=squonk", js: HANDLES["mythic-masters"]!.state, size: { w: 1280, h: 720 }, mobile: false, settle: 3000 });
  expect(parse(["two-fronts", "/?battle=1", "--js", "twoFronts.end('win')", "--shot", "a.png", "--size", "800x600", "--settle", "500"])).toMatchObject({ app: "two-fronts", path: "/?battle=1", js: "twoFronts.end('win')", shot: "a.png", size: { w: 800, h: 600 }, settle: 500 });
  expect(parse(["--url", "http://127.0.0.1:5173", "--js", "1+1", "--mobile"])).toMatchObject({ url: "http://127.0.0.1:5173", js: "1+1", mobile: true, size: { w: 390, h: 844 } });
  expect(parse(["two-fronts", "--cmd", "tf_jump", '{"world":"desert"}']).js).toBe('await __commands.run("tf_jump", {"world":"desert"})');
  expect(parse(["two-fronts", "--cmd", "tf_state", "--mobile"])).toMatchObject({ js: 'await __commands.run("tf_state", {})', mobile: true });
  expect(parse(["--list"]).list).toBe(true);
  expect(parse(["some-app"]).js).toBeUndefined();
});

test("a long answer is cut with a note, and the list names every handle", () => {
  expect(show({ a: 1 })).toBe('{\n "a": 1\n}');
  expect(show(undefined)).toBe("undefined");
  const big = show("x".repeat(MAX_OUT * 2));
  expect(big.length).toBeLessThan(MAX_OUT + 80);
  expect(big).toContain("more characters: ask for less");
  expect(listLines().join("\n")).toContain("mythic-masters: mythicMasters.state()");
});

test("--js is an async function body: statements run and the last expression is the answer (#5560)", async () => {
  const run = (js: string) => new Function(`return (async () => {\n${asyncBody(js)}\n})()`)() as Promise<unknown>;
  expect(await run("1 + 1")).toBe(2);
  expect(await run("const c = await Promise.resolve(3); const d = 'a;b'; ({ c, d })")).toEqual({ c: 3, d: "a;b" });
  expect(await run("globalThis.__c = await Promise.resolve(4); await new Promise(r => setTimeout(r, 1)); ({ c: globalThis.__c });")).toEqual({ c: 4 });
  expect(await run("(async () => { const x = 5; return x })()")).toBe(5);
  expect(await run("const x = 6; return x")).toBe(6);
  expect(await run("[1, 2].map(n => { const m = n * 2; return m }) // doubled")).toEqual([2, 4]);
});

test("--before-after shoots the base's copy of an app and the working tree's, side by side in one page (#5909)", async () => {
  const out = mkdtempSync(join(tmpdir(), "probe-pair-"));
  const run = Bun.spawnSync(["bun", "scripts/probe.ts", "hello-world", "--before-after", out, "--base", "HEAD", "--settle", "500", "--js", "document.title"], { cwd: join(import.meta.dir, ".."), stdout: "pipe", stderr: "pipe" });
  const said = run.stdout.toString() + run.stderr.toString();
  expect(run.exitCode, said).toBe(0);
  expect(said).toContain("before (HEAD):");
  const png = (f: string) => [...readFileSync(join(out, f)).subarray(1, 4)].map((c) => String.fromCharCode(c)).join("");
  expect([png("before.png"), png("after.png")]).toEqual(["PNG", "PNG"]);
  const html = readFileSync(join(out, "before-after.html"), "utf8");
  expect(html.match(/data:image\/png;base64,/g)?.length).toBe(2);
  expect(html).toContain("Before: HEAD");
}, 180_000);

test("--before-after's base copy brings the other apps the app imports from, at the base commit (#6547)", async () => {
  const root = mkdtempSync(join(tmpdir(), "probe-base-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("apps/world/package.json", "{}");
  put("apps/world/src/keep.ts", 'import { push } from "../../splitter/src/git.ts";\nexport const x = push;\n');
  put("apps/splitter/package.json", "{}");
  put("apps/splitter/src/git.ts", 'export { y as push } from "../../frameworks/demo/src/y.ts";\n');
  put("apps/frameworks/demo/package.json", "{}");
  put("apps/frameworks/demo/src/y.ts", "export const y = 1;\n");
  put("apps/other/package.json", "{}");
  await Bun.$`git init -q ${root} && git -C ${root} add . && git -C ${root} -c user.name=t -c user.email=t@t commit -qm one`.quiet();
  const sha = (await Bun.$`git -C ${root} rev-parse --short HEAD`.quiet().text()).trim();
  try {
    expect(await baseTree(root, "world", "HEAD")).toBe(join(root, ".probe-base", sha, "apps/world"));
    const at = (p: string) => existsSync(join(root, ".probe-base", sha, p));
    expect([at("apps/world/src/keep.ts"), at("apps/splitter/src/git.ts"), at("apps/frameworks/demo/src/y.ts"), at("apps/other")]).toEqual([true, true, true, false]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("--before-after's base copy of a game marked export-ignore still has its files, so vite has a page to serve (#7012)", async () => {
  const root = mkdtempSync(join(tmpdir(), "probe-ignored-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put(".gitattributes", "apps/game export-ignore\n");
  put("apps/game/package.json", "{}");
  put("apps/game/index.html", "<!doctype html><title>game</title>\n");
  await Bun.$`git init -q ${root} && git -C ${root} add . && git -C ${root} -c user.name=t -c user.email=t@t commit -qm one`.quiet();
  try {
    const dir = await baseTree(root, "game", "HEAD");
    expect(readFileSync(join(dir!, "index.html"), "utf8")).toContain("<title>game</title>");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
