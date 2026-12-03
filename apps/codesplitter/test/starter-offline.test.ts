// GitHub out of reach (#6654): on the desktop a new game from the starter still comes, from this machine's own
// Rusty Buns checkout, and a dig that does need GitHub says so in a sentence, not a bare 500.
import { expect, test } from "bun:test";
import { local } from "./tarball-kit.ts";

test("GitHub cut off: the starter comes from this checkout, and a dig says GitHub can't be reached", async () => {
  const call = await local({ GH_CLI: "off" });
  const real = globalThis.fetch, asked: string[] = [];
  // Every call to GitHub fails the way a firewall or an outage does; everything else goes through.
  globalThis.fetch = Object.assign(async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (/github(usercontent)?\.com/.test(new URL(url).hostname)) { asked.push(url); throw Object.assign(new TypeError("Unable to connect"), { code: "ECONNREFUSED" }); }
    return real(input, init);
  }, real);
  try {
    await call("ana", "/api/login", { method: "POST", body: JSON.stringify({ name: "ana" }) });
    const res = await call("ana", "/api/github/starter", { method: "POST", body: JSON.stringify({ name: "moon-hop", title: "Moon Hop" }) });
    expect(res.status).toBe(201);
    expect(asked).toEqual([]);
    const repo = await call.artifacts.get("ana--moon-hop"), read = async (path: string) => (await repo.readFile({ ref: "main", path }))?.text();
    expect(JSON.parse((await read("package.json"))!).name).toBe("moon-hop");
    expect(await read("README.md")).toStartWith("# Moon Hop");
    // Only what git tracks comes along: no installs, no builds.
    expect(await repo.readFile({ ref: "main", path: "node_modules/.bin/vite" })).toBeNull();

    const dig = await call("ana", "/api/github/dig", { method: "POST", body: JSON.stringify({ repo: "someone/thing" }) });
    expect(dig.status).toBe(503);
    expect(await dig.json()).toMatchObject({ tag: "GitHubUnreachable", error: expect.stringContaining("GitHub can't be reached") });
  } finally { globalThis.fetch = real; }
});
