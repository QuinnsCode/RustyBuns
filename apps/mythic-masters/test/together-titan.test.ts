// Two friends in one region and one titan (#8234): called up on both pages at once, as the shared event does, the Blue Ox
// rises in one place, plays no film (that is for a walk alone), and stays one ox in the hunt while they run apart.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, waitFor } from "../../../scripts/chrome.ts";
import { noise, together, until, type Page } from "./together-kit.ts";

setDefaultTimeout(150_000); // slow: two pages open the world (20 s), then 38 s of a titan's omens, rise and hunt play in real time; about 60 s in all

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

test.skipIf(!chromePath())("two friends see one titan: it rises in one place, with no film, and stays together in the hunt", () => together(async ({ open }) => {
  const a = await open("hodag"), b = await open("squonk");
  // Region 3 opens once 1 is won; travel lands both by its arena, which the room believes.
  const go = "mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 0); mythicMasters.world.beat(1); mythicMasters.director.skip(); mythicMasters.book.close(); mythicMasters.world.travel(3)";
  for (const p of [a, b]) await p.eval(go);
  const here = (p: Page) => p.eval<{ online: number; region: number; quiet: boolean }>(`(() => { mythicMasters.director.skip(); mythicMasters.book.close(); const s = mythicMasters.world.state(); return { online: mythicMasters.world.online().friends.length, region: s.region, quiet: !s.shot && !s.rising.length && s.ground.loaded }; })()`);
  for (const p of [a, b]) await until(() => here(p), (s) => s.online === 1 && s.region === 3 && s.quiet, 60_000);
  // 20 m apart, then both are called at once.
  await b.eval("(() => { const s = mythicMasters.world.state(); mythicMasters.world.teleport(s.x + 14, s.z + 14); })()");
  const at = await b.eval<{ x: number; z: number }>("(({ x, z }) => ({ x, z }))(mythicMasters.world.state())");
  await until(() => a.eval<number>(`(() => { const f = mythicMasters.world.online().friends[0]; return f ? Math.hypot(f.x - ${at.x}, f.z - ${at.z}) : 1e9; })()`), (m) => m < 1);
  for (const p of [a, b]) await p.eval(WATCH);
  expect(await Promise.all([a, b].map((p) => p.eval<boolean>(`mythicMasters.titans.summon("blue-ox")`)))).toEqual([true, true]);
  // From the rise on they run apart, west and east. Fixed ways, clear of the city gate at (18570, 7665): inside a city a page's hunt stops.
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
