// Two friends in one region and one titan (#8234): called up on both pages at once, as the shared event does, the Blue Ox
// rises in one place, plays no film (that is for a walk alone), and stays one ox in the hunt while they run apart. And it
// hunts on, on both pages, while one of them is in the city, a lair's dungeon (#8398) or over on an island (#8442).
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, waitFor } from "../../../scripts/chrome.ts";
import { REGIONS } from "../src/regions.ts";
import { arenaOf } from "../src/world/world.ts";
import { noise, together, until, type Page } from "./together-kit.ts";

setDefaultTimeout(150_000); // slow: two pages open the world (20 s), then up to 38 s of a titan's omens, rise and hunt play in real time; about 60 s for the longer

type Seen = { at: number; id: string; phase: string; t: number; x: number; z: number; film: boolean };
/** Keeps what this page sees of the titan, five times a second, on the clock both pages share (one machine). */
const WATCH = `(() => { window.__seen = []; window.__watch = setInterval(() => { const h = mythicMasters.titans.state().hunt; if (h) __seen.push({ at: Date.now(), id: h.id, phase: h.phase, t: h.t, x: h.x, z: h.z, film: mythicMasters.films.state().playing !== null }); }, 200); })()`;

/** How far apart the two pages had the titan each time `a` looked, against what `b` saw nearest that moment. */
function apart(a: readonly Seen[], b: readonly Seen[]): { t: number; phase: string; m: number }[] {
  return a.flatMap((s) => {
    const o = b.reduce<Seen | null>((best, x) => (!best || Math.abs(x.at - s.at) < Math.abs(best.at - s.at) ? x : best), null);
    return o && Math.abs(o.at - s.at) < 400 ? [{ t: s.t, phase: s.phase, m: Math.hypot(o.x - s.x, o.z - s.z) }] : [];
  });
}

/** Both pages in region 3 with nothing on the screen, each seeing the other. */
async function meetInThree(pages: readonly Page[]) {
  // Region 3 opens once 1 is won; travel lands both by its arena, which the room believes.
  for (const p of pages) await p.eval("mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 0); mythicMasters.world.beat(1); mythicMasters.director.skip(); mythicMasters.book.close(); mythicMasters.world.travel(3)");
  const here = (p: Page) => p.eval<{ online: number; region: number; quiet: boolean }>(`(() => { mythicMasters.director.skip(); mythicMasters.book.close(); const s = mythicMasters.world.state(); return { online: mythicMasters.world.online().friends.length, region: s.region, quiet: !s.shot && !s.rising.length && s.ground.loaded }; })()`);
  for (const p of pages) await until(() => here(p), (s) => s.online === 1 && s.region === 3 && s.quiet, 60_000);
}

test.skipIf(!chromePath())("two friends see one titan: it rises in one place, with no film, and stays together in the hunt", () => together(async ({ open }) => {
  const a = await open("hodag"), b = await open("squonk");
  await meetInThree([a, b]);
  // 20 m apart, then both are called at once.
  await b.eval("(() => { const s = mythicMasters.world.state(); mythicMasters.world.teleport(s.x + 14, s.z + 14); })()");
  const at = await b.eval<{ x: number; z: number }>("(({ x, z }) => ({ x, z }))(mythicMasters.world.state())");
  await until(() => a.eval<number>(`(() => { const f = mythicMasters.world.online().friends[0]; return f ? Math.hypot(f.x - ${at.x}, f.z - ${at.z}) : 1e9; })()`), (m) => m < 1);
  for (const p of [a, b]) await p.eval(WATCH);
  expect(await Promise.all([a, b].map((p) => p.eval<boolean>(`mythicMasters.titans.summon("blue-ox")`)))).toEqual([true, true]);
  // From the rise on they run apart, west and east. Fixed ways, clear of the city gate at (18570, 7665): walking in would end the run.
  const run = (dx: number, dz: number) => `(() => { window.__run = setInterval(() => { const h = mythicMasters.titans.state().hunt, w = mythicMasters.world.state(); if (h && h.phase !== "omen") mythicMasters.world.face(w.x + ${dx}, w.z + ${dz}); }, 100); mythicMasters.hold(["forward", "dash"]); })()`;
  await Promise.all([a.eval(run(-50, 0)), b.eval(run(50, -25))]);
  // The omens are 15 s and the rise 9, so this is 14 s of hunt, some 70 looks. Much longer and the ox can reach one of them.
  for (const p of [a, b]) await waitFor(p, "14 s of the hunt", "(mythicMasters.titans.state().hunt?.t ?? 0) > 38", 60_000, "mythicMasters.titans.state()");
  const [sa, sb] = await Promise.all([a, b].map((p) => p.eval<Seen[]>("(clearInterval(window.__run), clearInterval(window.__watch), mythicMasters.hold(null), window.__seen)")));
  if (!sa || !sb) throw new Error("nothing was seen");
  const far = apart(sa, sb), gaps = (ph: string) => far.filter((f) => f.phase === ph).map((f) => f.m).sort((p, q) => p - q), hunt = gaps("hunt");
  expect(hunt.length).toBeGreaterThan(50);
  expect(gaps("rise").at(-1)).toBeLessThan(5);
  // Under a metre most of the time. A page that stalls falls up to 1.5 s behind (titans.ts LEVEL) at 8 m a second until
  // it is told again, so the worst has room for that; the ox is 110 m long. Before #8234 it was 363 m, all hunt long.
  expect(hunt[hunt.length >> 1]).toBeLessThan(5);
  expect(hunt.at(-1)).toBeLessThan(40);
  expect([...sa, ...sb].some((s) => s.film)).toBe(false); // the film is for a walk alone (#8309)
  // Its clock never waited on either page, as it does for the film's 37 s.
  for (const s of [sa, sb]) expect(Math.max(...s.map((x) => x.at - s.find((y) => y.t === x.t)!.at))).toBeLessThan(8000);
  expect(noise(a, b)).toEqual([]);
}));

type Here = { t: number | null; phase: string | null; safe: boolean; friends: { id: string; safe: boolean }[]; soul: unknown; film: boolean; pill: boolean };
const HERE = `(() => { const s = mythicMasters.titans.state(); return { t: s.hunt?.t ?? null, phase: s.hunt?.phase ?? null, safe: !!s.hunt?.safe, friends: s.hunt?.friends ?? [], soul: s.soul, film: mythicMasters.films.state().playing !== null, pill: !document.querySelector(".titan-eye").hidden }; })()`;

test.skipIf(!chromePath())("the hunt goes on while a friend is in the city, a lair's dungeon or over on an island, and can't take them there", () => together(async ({ open }) => {
  const a = await open("hodag"), b = await open("squonk");
  await meetInThree([a, b]);
  const gate = await a.eval<{ x: number; z: number; yaw: number }>("mythicMasters.world.state().cities.find((c) => c.n === 3)");
  /** `m` metres out from the gate, or in past it. */
  const stand = (p: Page, m: number) => p.eval<boolean>(`mythicMasters.world.teleport(${gate.x + Math.sin(gate.yaw) * m}, ${gate.z + Math.cos(gate.yaw) * m})`);
  // Both on the gate's doorstep, where it can't follow, so nobody has to run.
  for (const p of [a, b]) expect(await stand(p, 9)).toBe(true);
  expect(await Promise.all([a, b].map((p) => p.eval<boolean>(`mythicMasters.titans.summon("blue-ox")`)))).toEqual([true, true]);
  await Promise.all([a, b].map((p) => p.eval(`mythicMasters.titans.skipTo("hunt")`)));
  /** A stretch of the hunt with `a` inside: its hunt keeps time with b's, nothing of it shows or takes them, and b's page knows a is safe. */
  const inside = async (where: "city" | "lock" | "isle") => {
    // the boat's lines play before it lands you: cut
    await waitFor(a, `a in the ${where}`, `(mythicMasters.director.cut(), !!mythicMasters.world.state().${where})`, 30_000, "mythicMasters.world.state().sailing");
    const t0 = (await a.eval<Here>(HERE)).t ?? NaN;
    // On the hunt's clock, not ours: a machine with no GPU runs game time behind real time (#8473).
    await waitFor(a, `3 s of the hunt from in the ${where}`, `(mythicMasters.titans.state().hunt?.t ?? 0) - ${t0} > 3`, 60_000, "mythicMasters.titans.state()");
    // Level (titans.ts LEVEL) at some look, not at any one: a slow page drifts between tellings, which come once a second of
    // the teller's own game time. Before #8491 a page behind a friend in the lair was never told, and only fell further back.
    const both = () => Promise.all([a.eval<Here>(HERE), b.eval<Here>(HERE)]);
    await until(both, ([p, q]) => p.t !== null && q.t !== null && Math.abs(p.t - q.t) <= 1.5, 20_000);
    const [ha, hb] = await both();
    expect(ha).toMatchObject({ phase: "hunt", safe: true, soul: null, film: false, pill: false });
    expect(hb.friends.map((f) => f.safe)).toEqual([true]);
  };
  // In by the ring's far side, 50 m behind the gate, as someone walking up from the back would.
  expect(await stand(a, -50)).toBe(true);
  await inside("city");
  await a.eval("mythicMasters.world.leaveCity()");
  // At the lair's mouth, where walking up to it takes you in.
  const lair = arenaOf(REGIONS[2]!);
  expect(await a.eval<boolean>(`mythicMasters.world.teleport(${lair.x}, ${lair.z}) && mythicMasters.world.enterLock(3)`)).toBe(true);
  await inside("lock");
  await a.eval("mythicMasters.world.leaveLock()");
  // At the end of the pier, where the boat takes you over. That is where b's page has you meanwhile, and nothing gets you there.
  expect(await a.eval<boolean>("(() => { const { x, z } = mythicMasters.world.state().ports[0]; return mythicMasters.world.teleport(x, z); })()")).toBe(true);
  await inside("isle");
  expect(noise(a, b)).toEqual([]);
}));
