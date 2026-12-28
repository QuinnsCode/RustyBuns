// The titans through the running game (#8223): each comes when summoned; you run from the ox and live, and the Book writes
// its page; you stand still for the megalodon, it takes you, and you wake by your last fire with everything you bound.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then two hunts are played in headless Chrome

type Hunt = { id: string; phase: string; d: number } | null;
type Spot = { x: number; z: number };

test.skipIf(!chromePath())("each titan comes when called; run from one and live, stand still for one and wake at the fire", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 960, h: 540 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    // Region 3 opens once 1 is won, and region 4 once 5 is.
    await tab.eval("mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 0); for (const n of [1, 3, 5]) mythicMasters.world.beat(n)");
    const quiet = "(mythicMasters.director.skip(), mythicMasters.book.close(), true)", state = "mythicMasters.titans.state()";
    const settled = `${quiet} && (() => { const s = mythicMasters.world.state(); return !s.shot && !s.rising.length && s.ground.loaded && Math.hypot(s.ground.patches.near.x - s.x, s.ground.patches.near.z - s.z) < 100 && !s.ground.patches.dirty.some(Boolean); })()`;
    /** Goes to a spot in the titan's own country (twice: the ground there sharpens once you arrive) and calls it. */
    const call = async (id: string) => {
      for (let i = 0; i < 2; i++) {
        expect(await tab.eval<boolean>(`(() => { const s = mythicMasters.titans.stage("${id}"); return !!s && mythicMasters.world.teleport(s.x, s.z); })()`)).toBe(true);
        await waitFor(tab, `the ground for ${id}`, settled, 25_000, "mythicMasters.world.state().ground");
      }
      expect(await tab.eval<boolean>(`mythicMasters.titans.summon("${id}")`)).toBe(true);
      expect((await tab.eval<Hunt>(`${state}.hunt`))?.phase).toBe("omen");
    };

    await call("leviathan");
    await tab.eval("mythicMasters.titans.clear()");

    // The ox rises on its film the first time, and waits for it. A key skips it, and the hunt is on: run where the
    // game says to. Its open ground is by the edge of the world, so across the ox's path can be into the sea.
    await call("blue-ox");
    await waitFor(tab, "the ox's set", "mythicMasters.films.state().ready === 'blue-ox'", 90_000, "mythicMasters.films.state()");
    await tab.eval(`mythicMasters.titans.skipTo("rise")`);
    await waitFor(tab, "its film", "mythicMasters.films.state().playing?.t > 1", 60_000, "mythicMasters.films.state()");
    expect((await tab.eval<Hunt>(`${state}.hunt`))?.phase).toBe("rise");
    await tab.eval("mythicMasters.director.skip()");
    await waitFor(tab, "the hunt after the film", `mythicMasters.films.state().playing === null && ${state}.hunt?.phase === "hunt"`, 60_000, state);
    await tab.eval(`window.__run = setInterval(() => { const to = ${state}.goal; if (to) mythicMasters.world.face(to.x, to.z); }, 100); mythicMasters.hold(["forward", "dash"])`);
    await waitFor(tab, "twelve seconds of the ox's hunt lived through, and a run long enough to pay", `(${state}.hunt?.t ?? 0) > 36 && ${state}.run.m > 45`, 60_000, state);
    expect((await tab.eval<{ soul: unknown }>(state)).soul).toBeNull();
    // Then into a fire: that ends the chase, pays the line-up, keeps the run, and the ox turns to go.
    const xp = "mythicMasters.journey.state().party.map((m) => m.level * 1e4 + m.xp)", before = await tab.eval<number[]>(xp);
    await tab.eval(`clearInterval(window.__run); mythicMasters.hold(null); (() => { const w = mythicMasters.world.state(), p = mythicMasters.world.places(3).filter((q) => q.kind === "fire").sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))[0]; mythicMasters.world.teleport(p.x, p.z); })()`);
    await waitFor(tab, "away by the fire", `${quiet} && ${state}.run.how === "safe" && ${state}.hunt?.phase === "leave"`, 60_000, state);
    expect((await tab.eval<number[]>(xp)).every((n, i) => n > before[i]!)).toBe(true);
    await waitFor(tab, "the ox gone", `${quiet} && ${state}.hunt === null`, 60_000, state);
    await tab.eval("clearInterval(window.__run); mythicMasters.hold(null)");
    const ran = await tab.eval<{ "blue-ox": { lived: number; taken: number; best: number } }>("mythicMasters.journey.state().titans");
    expect(ran).toEqual({ "blue-ox": { lived: 1, taken: 0, best: expect.any(Number) } });
    expect(ran["blue-ox"].best).toBeGreaterThanOrEqual(40);

    // A fire lit in the Pine Barrens, then the megalodon, standing still on the sand.
    const fire = await tab.eval<Spot & { id: string }>(`(() => { mythicMasters.world.travel(1); const camps = mythicMasters.believers.state().groups.map((g) => g.camp); return mythicMasters.world.places(1).find((p) => p.kind === "fire" && !camps.includes(p.id)); })()`);
    expect(await tab.eval<boolean>(`mythicMasters.world.teleport(${fire.x}, ${fire.z})`)).toBe(true);
    await waitFor(tab, "the fire lit", `${quiet} && mythicMasters.journey.state().fires.includes(${JSON.stringify(fire.id)})`, 30_000);
    const party = await tab.eval<unknown>("mythicMasters.journey.state().party.map((m) => m.id)");
    await call("megalodon");
    await tab.eval(`mythicMasters.titans.skipTo("hunt")`);
    await waitFor(tab, "it takes you", `${state}.soul !== null`, 90_000, state);
    await waitFor(tab, "your soul back", `${state}.soul === null`, 40_000, state);
    const me = await tab.eval<Spot>("mythicMasters.world.state()");
    expect(Math.hypot(me.x - fire.x, me.z - fire.z)).toBeLessThan(10);
    expect(await tab.eval<unknown>("mythicMasters.journey.state().titans.megalodon")).toEqual({ lived: 0, taken: 1 });
    expect(await tab.eval<unknown>("mythicMasters.journey.state().party.map((m) => m.id)")).toEqual(party);
  } finally {
    chrome.stop(); vite.stop();
  }
});
