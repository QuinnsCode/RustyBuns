// Chrome over CDP (scripts/chrome.ts): it dies with whatever started it, and a stuck page fails at once with what was
// stuck, not minutes later at the test's timeout: a page whose image never arrives is LoadStalled naming that image,
// and a wait that never comes true is NeverTrue with the last value it saw.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Cdp, chromePath, chromeStartMs, freePort, launchChrome, load, LoadStalled, NeverTrue, openTab, startVite, until } from "./chrome.ts";

setDefaultTimeout(90_000); // a Chrome left running a minute after its parent is killed, and Chrome's own start

const running = (dir: string) => Bun.spawnSync(["pgrep", "-f", "--", dir]).stdout.toString().trim().split("\n").filter(Boolean).length;

// #4905: a probe or test killed by a timeout left its Chrome running for days; 37 of them filled the office Mac's swap.
test.skipIf(!chromePath())("Chrome dies with the script that started it, even on kill -9", async () => {
  const child = Bun.spawn(["bun", "-e", `const c = await (await import(${JSON.stringify(`${import.meta.dir}/chrome.ts`)})).launchChrome(); console.log(c.dir); await Bun.sleep(120_000);`], { stdout: "pipe", stderr: "inherit" });
  const reader = child.stdout.getReader();
  let said = "";
  while (!said.includes("\n")) {
    const r = await reader.read();
    if (r.done) break;
    said += new TextDecoder().decode(r.value);
  }
  const dir = said.trim();
  expect(dir).toContain("chrome-cdp-");
  expect(running(dir)).toBeGreaterThan(0);
  child.kill(9);
  const t0 = Date.now();
  while ((running(dir) || existsSync(dir)) && Date.now() - t0 < 15_000) await Bun.sleep(250);
  expect(running(dir)).toBe(0);
  expect(existsSync(dir)).toBe(false);
});

test("CHROME=none finds no Chrome, wherever one is installed", () => {
  const was = process.env.CHROME;
  try {
    process.env.CHROME = "none";
    expect(chromePath()).toBeUndefined();
  } finally { if (was === undefined) delete process.env.CHROME; else process.env.CHROME = was; }
});

const hasChrome = !!chromePath();
let chrome: Awaited<ReturnType<typeof launchChrome>>;
const server = Bun.serve({
  port: 0,
  fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/never.png") return new Promise<Response>(() => {}); // answers nothing, ever
    const body = pathname === "/stuck" ? `<img src="/never.png">` : `<script>window.n = 1</script>`;
    return new Response(`<!doctype html><body>${body}</body>`, { headers: { "content-type": "text/html" } });
  },
});
const url = (p: string) => `http://127.0.0.1:${server.port}${p}`;
beforeAll(async () => { if (hasChrome) chrome = await launchChrome(); });
afterAll(() => { chrome?.stop(); server.stop(true); });

test.skipIf(!hasChrome)("a page that never loads names what it waits on, and a wait that never comes true says what it saw", async () => {
  const tab = await openTab(chrome.cdp, { w: 800, h: 600 });
  try {
    const stalled = await load(chrome.cdp, tab, url("/stuck"), 0, 2000).then(() => null, (e: unknown) => e);
    expect(stalled).toBeInstanceOf(LoadStalled);
    expect(stalled instanceof LoadStalled && stalled.pending).toContain(url("/never.png"));
    // the time it says is the time it waited, which a busy runner overshoots by a tenth or two
    expect(String(stalled)).toMatch(/\/stuck never finished loading after 2\.\d s: still waiting on .*\/never\.png/);

    await load(chrome.cdp, tab, url("/fine"), 0, 5000);
    await until(tab, "window.n === 1", "the script", 2000);
    const t0 = Date.now();
    const never = await until(tab, "window.n + 1", "n to reach 3", 1000).then(() => null, (e: unknown) => e);
    expect(never).toBeInstanceOf(NeverTrue);
    // #7402: and on which page, how far it loaded and what it still waits on
    expect(String(never)).toMatch(/n to reach 3 never came true in 1\.\d s on \/fine \(complete\), no request open \(last look: 2\)/);
    expect(Date.now() - t0).toBeLessThan(2000);
  } finally { await tab.close(); }
});

// #5992: git ignores an app's .rustybuns/vite.ts, so a fresh worktree (or the probe's origin/main copy) has none and
// vite stopped on the config's import; startVite writes the glue first.
test("startVite brings up an app whose vite config imports the boundary glue it has not written yet", async () => {
  const dir = join(import.meta.dir, "..", ".probe-base", `glue-${process.pid}`);
  mkdirSync(join(dir, "src"), { recursive: true });
  try {
    await Bun.write(join(dir, "package.json"), `{"name":"glue-test","private":true,"type":"module"}`);
    await Bun.write(join(dir, "vite.config.ts"), `import { rustybuns } from "./.rustybuns/vite";\nexport default { plugins: [rustybuns()] };\n`);
    await Bun.write(join(dir, "index.html"), `<!doctype html><title>glue</title><script type="module" src="/src/main.ts"></script>`);
    await Bun.write(join(dir, "src/main.ts"), `document.title = "up";\n`);
    const vite = await startVite(dir);
    try { expect(await (await fetch(vite.url)).text()).toContain("<title>glue</title>"); } finally { vite.stop(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// #7168: Chrome said its DevTools address but the socket never opened, and the start sat until the test hook's 60 s limit.
test("a DevTools socket that never opens fails fast, and Chrome's whole start fits inside a 60 s hook", async () => {
  const mute = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } }); // takes the connection, never answers
  try {
    const t0 = Date.now();
    const err = await Cdp.open(`ws://127.0.0.1:${mute.port}/devtools/browser/x`, 500).then(() => null, (e: unknown) => e);
    expect(String(err)).toMatch(/did not open in 0\.5 s/);
    expect(Date.now() - t0).toBeLessThan(3000);
  } finally { mute.stop(true); }
  expect(chromeStartMs).toBeLessThan(60_000);
}, 5000);

// #7416: Chrome said its address, but on a busy runner its socket took longer than 3 s to take a connection, and the
// start was thrown away. A refused connect is tried again within the socket's time, and a live Chrome is waited for.
test("a DevTools socket that refuses at first, then opens, connects", async () => {
  const port = await freePort();
  let up: ReturnType<typeof Bun.serve> | undefined;
  const later = setTimeout(() => {
    up = Bun.serve({ hostname: "127.0.0.1", port, fetch: (req, srv) => (srv.upgrade(req, { data: undefined }) ? undefined : new Response("no", { status: 400 })), websocket: { message() {} } });
  }, 700);
  try {
    const cdp = await Cdp.open(`ws://127.0.0.1:${port}/devtools/browser/x`, 5000);
    expect(cdp).toBeInstanceOf(Cdp);
    cdp.close();
  } finally { clearTimeout(later); up?.stop(true); }
  // and a Chrome that exits meanwhile ends the wait at once, saying so
  const t0 = Date.now();
  const gone = await Cdp.open(`ws://127.0.0.1:${await freePort()}/x`, 5000, () => Date.now() - t0 < 300).then(() => null, (e: unknown) => e);
  expect(String(gone)).toMatch(/did not open in 5 s \(refused \d+ times\) \(Chrome exited\)/);
  expect(Date.now() - t0).toBeLessThan(2000);
}, 10_000);
