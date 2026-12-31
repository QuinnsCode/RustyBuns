// The desktop app serves every page the web has (pages.ts), through the desktop host's own asset server, with /desk and
// /sesh/<name> landing on the DAW as the Worker's do online.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { serve } from "@rustybuns/shell-bun";
import { DESKTOP_REDIRECTS, PAGES, pageInputs } from "../pages";

const app = resolve(import.meta.dir, "..");

test("every page the desktop builds is an HTML file in the app", () => {
  for (const file of Object.values(pageInputs(app))) expect(existsSync(file)).toBe(true);
  expect(PAGES).toEqual(expect.arrayContaining(["index", "door", "learn", "builder", "amp", "studio", "rooms", "jam", "decks", "eurorack", "speakers"]));
});

test("the desktop host opens every page, and /desk, /sesh/<name>, /green-room, /home and /paths go where they do online", async () => {
  // a desktop build's shape: each page by name, an asset, and the _redirects the desktop build writes
  const dir = mkdtempSync(join(tmpdir(), "fm-desktop-"));
  for (const p of PAGES) writeFileSync(join(dir, `${p}.html`), p);
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "main.js"), "js");
  writeFileSync(join(dir, "_redirects"), DESKTOP_REDIRECTS);
  const shell = serve({ assets: dir });
  shell.mount({ async fetch() { return new Response("no page", { status: 404 }); } }, {});
  const get = (p: string) => fetch(shell.url + p, { redirect: "manual" });
  const body = async (p: string) => { const r = await get(p); return [r.status, await r.text()]; };
  try {
    for (const p of PAGES.filter((p) => p !== "index")) {
      expect(await body(`/${p}.html`)).toEqual([200, p]);
      expect(await body(`/${p}`)).toEqual([200, p]);
    }
    expect(await body("/")).toEqual([200, "index"]);
    expect(await body("/?room=desktop&back=%2Fjam.html")).toEqual([200, "index"]);
    expect(await body("/desk")).toEqual([200, "index"]);
    expect(await body("/desk?play=guitar")).toEqual([200, "index"]);
    expect(await body("/sesh/blue-fox")).toEqual([200, "index"]);
    expect(await body("/assets/main.js")).toEqual([200, "js"]);
    expect(await body("/green-room?path=mix")).toEqual([200, "door"]);
    for (const old of ["/paths", "/home"]) { const r = await get(old); expect([r.status, r.headers.get("location")]).toEqual([302, "/green-room"]); }
  } finally {
    await shell.stop();
  }
});
