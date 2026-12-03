// The Terminal tab's journey (#6887), through the running app in headless Chrome: a repo page loads nothing of
// unkernel, opening the tab boots Alpine with the repo read-only at /repo, `ls /repo` lists its files and
// `cat /repo/README.md` prints the file. The kernel and image come from the UNKERNEL bucket's local twin, filled by
// scripts/unkernel-files.ts (the image downloads once from the pinned upstream release, then stays cached).
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { r2, serve } from "@rustybuns/shell-bun";
import { launchChrome, load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { unkernelFiles } from "../scripts/unkernel-files.ts";
import { local } from "../src/local.ts";
import worker from "../src/worker.ts";

setDefaultTimeout(240_000); // the image's first download, the build, then a kernel booting on CI's CPU
const closers: (() => unknown)[] = [];
afterAll(() => { for (const c of closers.reverse()) c(); });

test("a repo page loads no Linux; the Terminal tab boots a shell over the repo's files", async () => {
  const bucket = mkdtempSync(join(tmpdir(), "cs-unkernel-"));
  await unkernelFiles(bucket);
  const call = await local({ GH_CLI: "off", UNKERNEL: r2(bucket) });
  closers.push(() => call.close());
  await Bun.$`bun run build.ts`.cwd(join(import.meta.dir, "..")).quiet();
  const shell = serve({ port: 0, assets: join(import.meta.dir, "../dist/client"), runWorkerFirst: ["/api"] });
  shell.mount(worker, call.env);
  closers.push(() => shell.stop());
  const send = (path: string, body: unknown) => call("ryan", "/api" + path, { method: "POST", body: JSON.stringify(body) });
  await send("/login", { name: "ryan" });
  await send("/repos", { name: "lab", visibility: "public" });
  await send("/repos/ryan/lab/files", { path: "README.md", content: "# lab\nhello from the lab repo\n" });
  await send("/repos/ryan/lab/files", { path: "src/main.ts", content: "export const answer = 42;\n" });

  const chrome = await launchChrome();
  closers.push(() => chrome.stop());
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  const asked: string[] = [];
  chrome.cdp.on((m) => { if (m.sessionId === tab.sessionId && m.method === "Network.requestWillBeSent") asked.push(m.params.request.url); });
  await load(chrome.cdp, tab, `${shell.url}/#/r/ryan/lab`, 500);
  await waitFor(tab, "the repo's Terminal button", `document.querySelector("#terminal-tab")`);
  // Nothing of it with the page: not the tab's code, not unkernel's.
  expect(asked.filter((u) => /unkernel|terminal\.js/.test(u))).toEqual([]);

  await tab.eval(`document.querySelector("#terminal-tab").click()`);
  const state = "window.csTerminal?.state()";
  await waitFor(tab, "the shell's first prompt", `window.csTerminal?.state().phase === "ready" && window.csTerminal.state().output.trim().length > 0`, 180_000, state);
  const run = async (line: string, shows: RegExp) => {
    await tab.eval(`(() => { const f = document.querySelector(".term-in"); f.line.value = ${JSON.stringify(line)}; f.requestSubmit(); })()`);
    await waitFor(tab, `${line} printing ${shows}`, `${shows}.test(window.csTerminal.state().output)`, 60_000, state);
  };
  await run("ls /repo", /README\.md\s+src/);
  await run("cat /repo/README.md", /hello from the lab repo/);
  // Read-only: the guest can't write the repo.
  await run("touch /repo/new.txt || echo refused", /refused/);
  // Every request after the click stayed on this site: no Wisp, no CDN.
  expect(asked.filter((u) => !u.startsWith(shell.url) && !u.startsWith("data:") && !u.startsWith("blob:"))).toEqual([]);
  expect(asked.some((u) => u.includes("/unkernel/") && u.endsWith("/alpine.erofs"))).toBe(true);
});
