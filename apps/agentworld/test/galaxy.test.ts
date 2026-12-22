// Agent Galaxy through the running app: the dev server (scripts/dev.ts, the same galaxy and saved-world logic the
// Durable Objects run) and two rooms open in headless Chrome over CDP (scripts/chrome.ts), each in its own browser,
// signed in as its own person (a stand-in eqosys, eqosys-kit.ts) with a world its AI made, each walking as its own
// character through window.agentGalaxy. One journey, in order: two people claim two plots (and keep them), one walks
// off an edge onto the plot next door, each sees the other walk, an empty plot shows as empty, and a room that saved
// its world runs it for a neighbour who steps onto its plot. Plus the doors a page from another site may not use.
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { type Cdp, freePort, launchChrome, load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { cellOf, Galaxy as GalaxyMap, keptFree, memoryKv, spiral } from "../src/galaxy.ts";
import { wonderPage } from "../src/wonderWorlds.ts";
import { WONDERS } from "../src/wonders.ts";
import { enterSigned, fakeEqosys, ROAM_OPEN, signIn } from "./eqosys-kit.ts";
import { triangle } from "./session.ts";

setDefaultTimeout(120_000); // Bun bundles the page cold, then two tabs walk it
// A test that runs out of time fails as "timed out", without the wait it was in (#6593). The two 3D tests get more
// time than all their waits added up, so a slow machine fails on a named wait instead.
const LAND_MS = 300_000, KIT_MS = 180_000;

test("the spiral: cell n to (x, y) and back, every third cell kept free for invites", () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => spiral(n))).toEqual([
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: -1, y: 1 },
    { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 2, y: -1 },
  ]);
  for (let n = 0; n < 400; n++) { const { x, y } = spiral(n); expect(cellOf(x, y)).toBe(n); }
  expect([1, 2, 3, 4, 5, 6].map(keptFree)).toEqual([false, false, true, false, false, true]);
});

test("the twelve wonders stand round the city: never claimed, never invited onto, on everyone's map", async () => {
  const galaxy = new GalaxyMap(memoryKv()), at = new Set(WONDERS.map((w) => `${w.x},${w.y}`));
  const claims = await Promise.all(Array.from({ length: 30 }, (_, i) => galaxy.claim(`eq:p${i}`, `room${i}`)));
  expect(claims.filter((c) => at.has(`${c.x},${c.y}`))).toEqual([]);
  expect(await galaxy.held()).toBe(30);
  const invites = await Promise.all(claims.map((_, i) => galaxy.invite(`eq:p${i}`, {})));
  expect(invites.filter((v) => v && at.has(`${v.x},${v.y}`))).toEqual([]);
  const map = await galaxy.around(0, 0, 2);
  expect(map.filter((p) => p.id?.startsWith("w-")).map((p) => p.id).sort()).toEqual(WONDERS.map((w) => `w-${w.slug}`).sort());
  // Every wonder has its world, and no door hands out a wonder as if it were someone's room.
  expect(WONDERS.filter((w) => !wonderPage(`w-${w.slug}`)?.files["world.js"]?.includes("@world/kit"))).toEqual([]);
  expect((await galaxy.http(new Request("http://x/api/galaxy/world/w-space-vortex"), "/world/w-space-vortex", async () => new Response(null, { status: 500 }))).status).toBe(404);
});

interface Galaxy {
  in: boolean; error: string | null; me: { x: number; y: number; id: string } | null; riding: boolean;
  plot: { x: number; y: number } | null; pos: { x: number; z: number } | null;
  plots: { x: number; y: number; id: string | null; empty: boolean; city: boolean; mine: boolean }[];
  players: { id: string; x: number; y: number; px: number; pz: number }[];
  live: { kind: string; id: string | null; files: { path: string; bytes: number }[] } | null;
  shows: Record<string, string>;
  preload: { lands: string[] };
  look: { paint: number; head: string; eyes: string; top: string; feet: string } | null; building: boolean;
  air: { weather: string; fps: number; top: string; bloom: number } | null;
}

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let server: ReturnType<typeof Bun.spawn>;
let base = "";
const eqosys = await fakeEqosys();
beforeAll(async () => {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "ignore", stderr: "inherit" });
  chrome = await launchChrome();
  for (let i = 0; i < 300; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await Bun.sleep(100); }
});
afterAll(() => { chrome?.stop(); server?.kill(); eqosys.stop(); });

const roomName = (tag: string) => `${tag}${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`.slice(0, 16);

/** A room in its own browser, signed in as `who`, its world made: the AI's write loaded clean and was saved. */
async function open(cdp: Cdp, room: string, who: string, query = "") {
  const tab = await openTab(cdp, { w: 1024, h: 720 }, false, true);
  await load(cdp, tab, `${base}/r/${room}${query}`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  await waitFor(tab, "the galaxy handle", "!!window.agentGalaxy");
  eqosys.as({ id: `u_${who}`, email: `${who}@example.com`, name: who });
  await signIn(tab, eqosys.url);
  await page(`__commands.run("page_write_file", { path: "index.html", text: "<!doctype html><canvas></canvas>" })`);
  await waitFor(tab, "the world made", ROAM_OPEN, 15_000);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 15_000, "agentGalaxy.state()", 50);
  return {
    room, tab, page, until,
    enter: () => enterSigned<Galaxy>(tab),
    leave: () => page<Galaxy>("agentGalaxy.leave()"),
    walk: (dx: number, dz: number) => page<Galaxy>(`agentGalaxy.walk(${dx}, ${dz})`),
    state: () => page<Galaxy>("agentGalaxy.state()"),
    errors: () => tab.noise.filter((n) => !n.startsWith("HTTP ")),
  };
}

describe("two rooms in Agent Galaxy", () => {
  let a: Awaited<ReturnType<typeof open>>, b: Awaited<ReturnType<typeof open>>;
  let meA: NonNullable<Galaxy["me"]>, meB: NonNullable<Galaxy["me"]>;

  test("each gets its own plot, and pressing again gives the same one back", async () => {
    [a, b] = [await open(chrome.cdp, roomName("a"), "ada"), await open(chrome.cdp, roomName("b"), "bob")];
    const first = await a.enter();
    expect(first).toMatchObject({ in: true, error: null, pos: { x: 0.5, z: 0.5 }, live: { kind: "mine" } });
    meA = first.me!;
    expect(await a.leave()).toMatchObject({ in: false });
    expect((await a.enter()).me).toEqual(meA);
    meB = (await b.enter()).me!;
    expect(meB.id).not.toBe(meA.id);
    expect([meB.x, meB.y]).not.toEqual([meA.x, meA.y]);
    // Two plots that touch, as the first two claims of the spiral do: (1, 0) and (1, 1).
    expect(Math.abs(meA.x - meB.x) <= 1 && Math.abs(meA.y - meB.y) <= 1).toBe(true);
  });

  test("an empty plot is in view and marked empty; the city is not", async () => {
    const plots = (await a.state()).plots;
    expect(plots.some((p) => p.empty && p.id === null)).toBe(true);
    expect(plots.find((p) => p.x === 0 && p.y === 0)).toMatchObject({ city: true, empty: false });
    expect(plots.find((p) => p.x === meA.x && p.y === meA.y)).toMatchObject({ mine: true, empty: false });
  });

  test("each sees the other's character, and sees it move", async () => {
    await a.until("B on A's screen", `agentGalaxy.state().players.some((p) => p.id === ${JSON.stringify(meB.id)})`);
    await b.until("A on B's screen", `agentGalaxy.state().players.some((p) => p.id === ${JSON.stringify(meA.id)})`);
    await b.walk(0.2, 0);
    await a.until("B moved", `agentGalaxy.state().players.some((p) => p.id === ${JSON.stringify(meB.id)} && Math.abs(p.px - 0.7) < 0.01)`);
  });

  test("a robot is built with picture buttons, seen by a neighbour, and kept for next time", async () => {
    // Neither has built one, so the builder came up by itself once the cloud lifted.
    await a.until("A's builder", "agentGalaxy.state().building");
    const press = (...names: string[]) => a.page(`${JSON.stringify(names)}.forEach((n) => document.querySelector('.robot-shop button[aria-label="' + n + '"]').click())`);
    await press("Green paint", "Dome head", "One big eye", "Propeller", "Hover");
    const built = { paint: 3, head: "dome", eyes: "one", top: "propeller", feet: "hover" };
    await b.until("A's robot on B's screen", `agentGalaxy.state().players.some((p) => p.id === ${JSON.stringify(meA.id)} && p.look.paint === 3 && p.look.feet === "hover")`);
    await press("Done");
    expect(await a.state()).toMatchObject({ building: false, look: built });
    await a.leave();
    expect(await a.enter()).toMatchObject({ look: built });
    await a.until("the cloud gone again", "(await new Promise((r) => setTimeout(r, 3000)), true)");
    expect((await a.state()).building).toBe(false);
    // The button brings it back.
    await a.page(`document.querySelector(".galaxy-robot").click()`);
    expect((await a.state()).building).toBe(true);
    await press("Done");
  });

  test("walking east off your plot lands you on the west edge of the plot next door", async () => {
    const s = await a.walk(0.6, 0);
    expect(s.plot).toEqual({ x: meA.x + 1, y: meA.y });
    expect(s.pos!.x).toBeCloseTo(0.1, 5);
    expect(s.pos!.z).toBeCloseTo(0.5, 5);
    expect(s.live!.kind).not.toBe("mine");
    // Back again: your own world runs live once more.
    expect((await a.walk(-0.6, 0)).live).toMatchObject({ kind: "mine", id: meA.id });
  });

  test("walking out to the wonders: each stands as moving land, and the Cloud Railway's train carries you off its platform", async () => {
    // A is on (1, 0): east is the Cloud Railway, north of it the Sky Dragon Roost, south of it the Upside-Down Sea.
    const visit = async (dx: number, dz: number, slug: string) => {
      const s = await a.walk(dx, dz);
      expect(s.live).toMatchObject({ kind: "wonder", id: `w-${slug}` });
      await waitFor(a.tab, `the ${slug} read as land`, `agentGalaxy.state().shows["${s.plot!.x},${s.plot!.y}"] === "land"`, 60_000, "agentGalaxy.state()");
      return s;
    };
    await visit(1, 0, "cloud-railway");
    await visit(0, -1, "dragon-roost");
    // Back to the railway's platform (its stop is at x 0, z -76 on the plot: 0.5 and 0.12 across) and stand still.
    const s = await a.walk(0, 1 + 0.12 - (await a.state()).pos!.z);
    expect(s.plot).toEqual({ x: 2, y: 0 });
    await a.walk(0.5 - s.pos!.x, 0);
    await waitFor(a.tab, "on the train", "agentGalaxy.state().riding", 60_000, "agentGalaxy.state()");
    // It carries you: still on, and away from where you got on.
    const on = (await a.state()).pos!;
    await waitFor(a.tab, "carried along", `(({ riding, pos }) => riding && Math.hypot(pos.x - ${on.x}, pos.z - ${on.z}) > 0.02)(agentGalaxy.state())`, 15_000, "agentGalaxy.state()");
    // A step gets you off where you are.
    expect((await a.walk(0, 0.02)).riding).toBe(false);
    const off = await a.state();
    await visit(0, 1 + 0.5 - off.pos!.z, "upside-down-sea");
    expect(a.errors()).toEqual([]);
    // Home again, for what follows.
    const here = await a.state();
    expect((await a.walk(meA.x + 0.5 - (here.plot!.x + here.pos!.x), meA.y + 0.5 - (here.plot!.y + here.pos!.z))).live).toMatchObject({ kind: "mine" });
  }, 300_000); // slow: five plots walked, three wonders read in frames, and up to a lap of the train (44 s) at the platform

  test("a room's saved world runs live for a neighbour who steps onto its plot", async () => {
    await a.page(`__commands.run("page_write_file", { path: "a.js", text: "// room A's own file" })`);
    for (let i = 0; i < 100; i++) {
      const saved = await fetch(`${base}/api/r/${a.room}/world`).then((r) => (r.ok ? r.json() : null));
      if (saved?.files?.["a.js"]) break;
      await Bun.sleep(100);
    }
    // B walks from its plot onto A's: north if A is north of it, and so on.
    const s0 = await b.state();
    const s = await b.walk((meA.x - s0.plot!.x) * 0.9, (meA.y - s0.plot!.y) * 0.9);
    expect(s.plot).toEqual({ x: meA.x, y: meA.y });
    expect(s.live).toMatchObject({ kind: "neighbour", id: meA.id });
    expect(s.live!.files.map((f) => f.path)).toContain("a.js");
    // Signed in, the neighbour's plot went in B's passport.
    await b.until("A's plot in B's passport", `agentGalaxy.state().passport.visited.includes(${JSON.stringify(meA.id)})`);
    expect([...a.errors(), ...b.errors()]).toEqual([]);
  });

  test("a new person picks a land with one tap, their AI changes it, and its weather is a visitor's too", async () => {
    // A and B stand aside meanwhile: CI draws every 3D page on its processor.
    await a.leave();
    await waitFor(b.tab, "a wonder read on B's screen", `agentGalaxy.state().preload.lands.some((id) => id.startsWith("w-"))`, 45_000, "agentGalaxy.state().preload");
    const wonders = (await b.state()).preload.lands.filter((id) => id.startsWith("w-"));
    await b.leave();
    const room = roomName("c"), tab = await openTab(chrome.cdp, { w: 390, h: 844 }, false, true);
    // Whatever happens here, A is back in and the new tab gone, so the next test fails only for its own reasons.
    try {
      await load(chrome.cdp, tab, `${base}/r/${room}`, 0);
      await waitFor(tab, "the galaxy handle", "!!window.agentGalaxy");
      eqosys.as({ id: "u_cy", email: "cy@example.com", name: "cy" });
      expect(await signIn(tab, eqosys.url)).toBe(room);
      // The picker comes once an agent is in.
      await waitFor(tab, "the relay", `!!document.querySelector(".live.on")`, 20_000);
      expect((await fetch(`${base}/api/r/${room}/status`, { method: "POST", body: "connected" })).ok).toBe(true);
      await waitFor(tab, "the land picker", `!!document.querySelector('[data-land="Neon city"]')`, 15_000);
      await tab.eval(`document.querySelector('[data-land="Neon city"]').click()`);
      await waitFor(tab, "the picker gone", `!document.querySelector("[data-land]")`, 15_000);
      // An edit counts as the AI's write: the world is made.
      expect(await tab.eval<boolean>(`__commands.run("page_edit_file", { path: "world.js", find: "flyers(9)", replace: "flyers(8)" }).then((r) => r.ok)`)).toBe(true);
      await waitFor(tab, "the world made", ROAM_OPEN, 90_000);
      const mine = (await enterSigned<Galaxy>(tab)).me!;
      await waitFor(tab, "rain on my own land", `agentGalaxy.state().air?.weather === "rain"`, 45_000, "agentGalaxy.state().air");
      await tab.eval("agentGalaxy.leave().then(() => 1)");
      // B walks over from its own plot, and back again for the tests after this one.
      const back = await b.enter(), from = back.plot!;
      // The wonders it had read are still there: read again, they kept the land it walks to waiting (#8304).
      expect(back.preload.lands).toEqual(expect.arrayContaining(wonders));
      await b.walk(mine.x - from.x, mine.y - from.y);
      await waitFor(b.tab, "the visitor in the rain", `agentGalaxy.state().shows["${mine.x},${mine.y}"] === "land" && agentGalaxy.state().air.weather === "rain"`, 45_000, "agentGalaxy.state().air");
      await b.walk(from.x - mine.x, from.y - mine.y);
    } finally {
      await tab.close();
      await a.enter().catch(() => {}); // never hide this test's own error behind the cleanup's
    }
  }, LAND_MS);

  test("a world built with the kit stands in 3D, the .glb its room keeps and all, for its owner and for a neighbour's next visit", async () => {
    expect((await fetch(`${base}/api/r/${a.room}/files/hero.glb`, { method: "PUT", body: triangle() })).ok).toBe(true);
    // Nothing but the model: there is land to show only if its shapes got into it.
    await a.page(`__commands.run("page_write_file", { path: "a.js", text: 'import { model } from "@world/kit"; model("hero.glb", { h: 40 });' })`);
    await a.page(`__commands.run("page_write_file", { path: "index.html", text: '<!doctype html><script type="module" src="a.js"></script>' })`);
    for (let i = 0; i < 100; i++) {
      const saved = await fetch(`${base}/api/r/${a.room}/world`).then((r) => (r.ok ? r.json() : null));
      if (saved?.files?.["index.html"]?.includes("a.js")) break;
      await Bun.sleep(100);
    }
    const plot = `agentGalaxy.state().shows["${meA.x},${meA.y}"] === "land"`;
    await waitFor(a.tab, "A's own land as shapes", plot, 45_000, "agentGalaxy.state()");
    await b.leave();
    await b.enter();
    await waitFor(b.tab, "A's land from B's plot", plot, 45_000, "agentGalaxy.state()");
    // The door the neighbour's browser used: by the plot's public id, and for models only.
    expect((await fetch(`${base}/api/galaxy/file/${meA.id}/hero.glb`)).status).toBe(200);
    expect((await fetch(`${base}/api/galaxy/file/${meA.id}/world.json`)).status).toBe(404);
  }, KIT_MS);

  test("an invite is an open plot's own address: the same each time, and whoever opens it builds right there", async () => {
    await a.enter();
    type Asked = { says: string; invite: { address: string; x: number; y: number; open: boolean } | null };
    const first = await a.page<Asked>("agentGalaxy.invite()");
    expect(first.invite).toMatchObject({ open: true });
    const at = first.invite!;
    expect(Math.abs(at.x - meA.x) <= 1 && Math.abs(at.y - meA.y) <= 1).toBe(true);
    expect((await a.page<Asked>("agentGalaxy.invite()")).invite?.address).toBe(at.address);
    const c = await open(chrome.cdp, roomName("c"), "cat", `?invite=${at.address}`);
    expect(await c.page<string>("location.search")).not.toContain(at.address);
    expect((await c.enter()).me).toMatchObject({ x: at.x, y: at.y });
    // Taken: the address still says where it was, and no longer that it is open.
    expect(await fetch(`${base}/api/galaxy/invite/${at.address}`).then((r) => r.json())).toMatchObject({ x: at.x, y: at.y, open: false });
    expect((await a.page<Asked>("agentGalaxy.invite()")).invite?.address).not.toBe(at.address);
  });
});

test("a page from another site can't claim a plot, save a room's world or open a player's socket", async () => {
  const evil = { origin: "https://elsewhere.example", "content-type": "application/json" };
  const claim = await fetch(`${base}/api/galaxy/claim`, { method: "POST", headers: evil, body: JSON.stringify({ room: "evilroom0001" }) });
  expect(claim.status).toBe(403);
  const save = await fetch(`${base}/api/r/evilroom0001/world`, { method: "PUT", headers: evil, body: JSON.stringify({ files: { "index.html": "<p>hi" } }) });
  expect(save.status).toBe(403);
  expect((await fetch(`${base}/api/r/evilroom0001/world`)).status).toBe(404);
  const dress = await fetch(`${base}/api/galaxy/robot`, { method: "PUT", headers: evil, body: JSON.stringify({ look: { paint: 0, head: "box", eyes: "two", top: "ears", feet: "legs" } }) });
  expect(dress.status).toBe(403);
  const socket = await fetch(`${base}/api/galaxy/socket?room=evilroom0001`, { headers: { ...evil, upgrade: "websocket", connection: "upgrade" } });
  expect(socket.status).toBe(403);
});
