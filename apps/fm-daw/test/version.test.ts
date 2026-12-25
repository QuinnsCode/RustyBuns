// The web and the desktop app say the same version when they come from the same commit, and the desktop can tell when
// the live site has moved on.
import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { check } from "@rustybuns/util/guard";
import { serve } from "@rustybuns/shell-bun";
import { stamp, tagMatches } from "../version.ts";
import { beside, Build, buildWords, liveBuild } from "../src/build.ts";

const app = resolve(import.meta.dir, "..");

test("the web and the desktop built from one commit carry one version", () => {
  const web = stamp("web", app), desktop = stamp("desktop", app);
  expect({ ...desktop, on: "web" }).toEqual(web);
  expect(web.commit).toMatch(/^[0-9a-f]{12}(-edited)?$/);
  expect(beside(desktop, web)).toBe("same");
});

test("a release tag for another number than package.json's fails the build", () => {
  expect(() => tagMatches("fm-daw-v0.2.0", "0.1.0")).toThrow("package.json says 0.1.0");
  for (const ref of ["fm-daw-v0.1.0", "fm-daw-v0.1.0-beta.1", "v0.9.0", "main", undefined]) expect(() => tagMatches(ref, "0.1.0")).not.toThrow();
});

test("the desktop reads the live site's build across origins, and knows an older, newer or unreadable one", async () => {
  const mine: Build = { version: "0.1.0", commit: "aaaaaaaaaaaa", at: 100, on: "desktop" };
  const live: Build = { version: "0.2.0", commit: "bbbbbbbbbbbb", at: 200, on: "web" };
  const dir = mkdtempSync(join(tmpdir(), "fm-version-"));
  cpSync(join(app, "public", "_headers"), join(dir, "_headers"));
  writeFileSync(join(dir, "version.json"), JSON.stringify(live));
  writeFileSync(join(dir, "index.html"), "page");
  const site = serve({ assets: dir });
  site.mount({ async fetch() { return new Response("no page", { status: 404 }); } }, {});
  try {
    expect((await fetch(`${site.url}/version.json`)).headers.get("access-control-allow-origin")).toBe("*");
    expect(await liveBuild(site.url)).toEqual(live);
    expect(beside(mine, live)).toBe("behind");
    expect(beside(mine, { ...live, at: 50 })).toBe("ahead");
    expect(await liveBuild(`${site.url}/gone`)).toBeNull();
  } finally { await site.stop(); }
  expect(check(Build, { ...live, on: "phone" })).toBeNull();
  expect(buildWords(mine)).toBe("Desktop 0.1.0 (aaaaaaa)");
});
